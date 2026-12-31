const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const { db } = require("./helpers");

process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "test-spreadsheet-id-000000000";
process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_PRIVATE_KEY = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 })
    .privateKey.export({ type: "pkcs8", format: "pem" });

test("sync: success, failure, retry without duplicate rows", async (t) => {
    t.mock.method(console, "warn", () => {});
    const sheet = [["Attendance ID"]];
    let down = false;
    const state = new Map();
    const records = [
        { id: 1, name: "=Sample", status: "PRESENT", check_in: "21:00:00", has_location: true, accuracy: 12 },
        { id: 2, name: "Sample B", status: "ABSENT", check_in: "22:00:00", has_location: false }
    ];
    db.answer = (sql, params) => {
        if (sql.includes("SELECT a.id")) return { rows: records.filter((r) => state.get(r.id) !== "SYNCED") };
        const status = sql.includes("'FAILED'") ? "FAILED" : "SYNCED";
        params[0].forEach((id) => state.set(id, status));
        return { rows: [] };
    };
    t.mock.method(globalThis, "fetch", async (url, options = {}) => {
        const reply = (body, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body });
        if (down) return reply({ error: { message: "unavailable" } }, false);
        if (url.includes("oauth2")) return reply({ access_token: "x" });
        if (url.includes("fields=")) return reply({ sheets: [{ properties: { title: "Attendance Records" } }] });
        if (url.includes(":append")) { sheet.push(...JSON.parse(options.body).values); return reply({}); }
        if (url.includes("values:batchUpdate")) return reply({});
        if (options.method === "GET") return reply({ values: sheet.map((row) => [row[0]]) });
        return reply({});
    });
    const { syncNow } = require("../sheets");

    down = true;
    assert.strictEqual((await syncNow()).failed, 2);
    assert.strictEqual(state.get(1), "FAILED");
    down = false;
    assert.strictEqual((await syncNow()).synced, 2);
    assert.strictEqual(sheet.length, 3);
    assert.strictEqual(sheet[2][7], "ABSENT");
    assert.strictEqual(sheet[2][6], "");
    assert.strictEqual(sheet[1][9], "Validated");

    // Lost database acknowledgement: syncing again updates the same rows
    state.clear();
    await syncNow();
    assert.strictEqual(sheet.length, 3);
});
