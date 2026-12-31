// Copies attendance from PostgreSQL (the source of truth) into Google Sheets
const fs = require("fs");
const jwt = require("jsonwebtoken");
const pool = require("./db");
const { context } = require("./demo");

const TAB = "Attendance Records";
const HEADER = ["Attendance ID", "Student ID", "Student Name", "Department", "Room Number",
    "Attendance Date", "Check-in Time", "Status", "GPS Accuracy", "Location Validation", "Sync Status"];
const BATCH = 500;

function getConfig() {
    const spreadsheetId = (process.env.GOOGLE_SHEETS_SPREADSHEET_ID || "").trim();
    let email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    let key = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
    const file = process.env.GOOGLE_SERVICE_ACCOUNT_FILE;
    if (file) {
        try {
            const json = JSON.parse(fs.readFileSync(file, "utf8"));
            email = json.client_email;
            key = json.private_key;
        } catch (error) {
            console.warn("Google credential file could not be read");
        }
    }
    const validId = /^[A-Za-z0-9_-]{20,}$/.test(spreadsheetId);
    return {
        spreadsheetId, email, key,
        url: validId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit` : null,
        configured: validId && Boolean(email && key)
    };
}

async function request(url, options) {
    const res = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
        const reason = body.error?.message || body.error_description || "request failed";
        throw new Error(`Google API ${res.status}: ${reason}`);
    }
    return body;
}

async function createClient(config) {
    const now = Math.floor(Date.now() / 1000);
    const assertion = jwt.sign({
        iss: config.email,
        scope: "https://www.googleapis.com/auth/spreadsheets",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600
    }, config.key, { algorithm: "RS256" });

    const { access_token } = await request("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
    });

    const base = `https://sheets.googleapis.com/v4/spreadsheets/${config.spreadsheetId}`;
    return (path, method = "GET", body) => request(base + path, {
        method,
        headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
        body: body && JSON.stringify(body)
    });
}

const range = (cells) => encodeURIComponent(`'${TAB}'!${cells}`);

async function ensureTab(api) {
    const meta = await api("?fields=sheets.properties.title");
    if (!meta.sheets.some((s) => s.properties.title === TAB)) {
        await api(":batchUpdate", "POST", { requests: [{ addSheet: { properties: { title: TAB } } }] });
    }
    await api(`/values/${range("A1:K1")}?valueInputOption=RAW`, "PUT", { values: [HEADER] });
}

const toRow = (r) => [String(r.id), r.register_number || "", r.name || "", r.department || "",
    r.room_number || "", r.attendance_date, r.status === "PRESENT" ? r.check_in || "" : "", r.status,
    r.accuracy == null ? "" : `${Math.round(r.accuracy)} m`,
    r.status === "PRESENT" && r.has_location ? "Validated" : "Not applicable", "Synced"];

async function runSync() {
    const config = getConfig();
    if (!config.configured) return { synced: 0, failed: 0 };

    const { rows } = await pool.query(
        `SELECT a.id, s.register_number, s.name, s.department, s.room_number,
                to_char(a.attendance_date, 'YYYY-MM-DD') AS attendance_date,
                to_char(a.marked_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI:SS') AS check_in,
                a.status, a.latitude IS NOT NULL AS has_location, y.accuracy
         FROM attendance a
         JOIN students s ON s.id = a.student_id
         LEFT JOIN attendance_sync y ON y.attendance_id = a.id
         WHERE y.status IS DISTINCT FROM 'SYNCED'
         ORDER BY a.id
         LIMIT ${BATCH}`
    );
    if (rows.length === 0) return { synced: 0, failed: 0 };

    const ids = rows.map((r) => r.id);
    try {
        const api = await createClient(config);
        await ensureTab(api);

        // Attendance ID decides between update and append, so retries never duplicate
        const existing = await api(`/values/${range("A:A")}`);
        const rowOf = new Map((existing.values || []).map((v, i) => [String(v[0]), i + 1]));
        const updates = [];
        const appends = [];
        for (const r of rows) {
            const at = rowOf.get(String(r.id));
            if (at) updates.push({ range: `'${TAB}'!A${at}:K${at}`, values: [toRow(r)] });
            else appends.push(toRow(r));
        }
        if (updates.length) await api("/values:batchUpdate", "POST", { valueInputOption: "RAW", data: updates });
        if (appends.length) {
            await api(`/values/${range("A:K")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
                "POST", { values: appends });
        }

        await pool.query(
            `INSERT INTO attendance_sync (attendance_id, status, synced_at)
             SELECT unnest($1::int[]), 'SYNCED', NOW()
             ON CONFLICT (attendance_id) DO UPDATE
             SET status = 'SYNCED', synced_at = NOW(), last_error = NULL`, [ids]
        );
        return { synced: ids.length, failed: 0, more: ids.length === BATCH };
    } catch (error) {
        console.warn("Google Sheets sync failed:", error.message);
        await pool.query(
            `INSERT INTO attendance_sync (attendance_id, status, attempts, last_error)
             SELECT unnest($1::int[]), 'FAILED', 1, $2
             ON CONFLICT (attendance_id) DO UPDATE
             SET status = 'FAILED', attempts = attendance_sync.attempts + 1, last_error = $2`,
            [ids, error.message.slice(0, 300)]
        );
        return { synced: 0, failed: ids.length, error: error.message };
    }
}

// One sync at a time, always against the real schema
let queue = Promise.resolve();
function syncNow() {
    const next = queue.then(() => context.run(false, async () => {
        let result = await runSync();
        let synced = result.synced;
        while (result.more) {
            result = await runSync();
            synced += result.synced;
        }
        return { ...result, synced };
    }));
    queue = next.catch(() => {});
    return next;
}

// Fire and forget: a Google problem must never affect attendance
function syncSoon() {
    syncNow().catch((error) => console.warn("Sheet sync skipped:", error.message));
}

// Route middleware: after a real attendance is saved, keep its GPS accuracy and sync
function syncAfterMark(req, res, next) {
    res.on("finish", () => {
        if (res.statusCode !== 201 || req.user.demo) return;
        context.run(false, () => pool.query(
            `INSERT INTO attendance_sync (attendance_id, accuracy)
             SELECT id, $2::real FROM attendance
             WHERE student_id = $1 AND attendance_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
             ON CONFLICT (attendance_id) DO UPDATE SET accuracy = EXCLUDED.accuracy`,
            [req.user.studentId, req.body.accuracy]
        ))
            .catch((error) => console.warn("Sync record not saved:", error.message))
            .finally(syncSoon);
    });
    next();
}

module.exports = { getConfig, syncNow, syncSoon, syncAfterMark, toRow, HEADER };
