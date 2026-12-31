const express = require("express");
const router = express.Router();
const pool = require("../db");
const sheets = require("../sheets");
const { verifyToken, authorizeRoles } = require("../middleware/authMiddleware");

router.use(verifyToken, authorizeRoles("WARDEN", "ADMIN"));

router.get("/status", async (req, res) => {
    // Demo users never see the real spreadsheet
    if (req.user.demo) return res.json({ demo: true, configured: false, url: null });
    const { configured, url } = sheets.getConfig();
    try {
        const { rows } = await pool.query(
            `SELECT COUNT(*) FILTER (WHERE y.status = 'SYNCED')::int AS synced,
                    COUNT(*) FILTER (WHERE y.status = 'FAILED')::int AS failed,
                    COUNT(*) FILTER (WHERE y.status IS NULL OR y.status = 'PENDING')::int AS pending,
                    MAX(y.synced_at) AS last_synced,
                    MAX(y.last_error) FILTER (WHERE y.status = 'FAILED') AS last_error
             FROM attendance a
             LEFT JOIN attendance_sync y ON y.attendance_id = a.id`
        );
        res.json({ configured, url, ready: true, ...rows[0] });
    } catch (error) {
        if (error.code === "42P01") return res.json({ configured, url, ready: false });
        console.log(error.message);
        res.status(500).json({ message: "Unable to read sync status" });
    }
});

router.post("/retry", async (req, res) => {
    if (!sheets.getConfig().configured) {
        return res.status(409).json({ message: "Google Sheets is not configured yet." });
    }
    try {
        const result = await sheets.syncNow();
        if (result.failed) return res.status(502).json({ message: `Sync failed. ${result.error}` });
        res.json({ message: `${result.synced} record(s) synchronized.` });
    } catch (error) {
        console.log(error.message);
        res.status(500).json({ message: "Sync could not run. Check that the migration was applied." });
    }
});

// Quote every cell and stop spreadsheet formulas from running
const cell = (value) => {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

router.get("/export", async (req, res) => {
    const { from, to } = req.query;
    const isDate = (d) => !d || /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (!isDate(from) || !isDate(to)) return res.status(400).json({ message: "Use dates as YYYY-MM-DD" });
    try {
        const { rows } = await pool.query(
            `SELECT s.register_number, s.name, s.department, s.room_number,
                    to_char(a.attendance_date, 'YYYY-MM-DD') AS day,
                    CASE WHEN a.status = 'PRESENT'
                         THEN to_char(a.marked_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI:SS') END AS time,
                    a.status
             FROM attendance a
             JOIN students s ON s.id = a.student_id
             WHERE ($1::date IS NULL OR a.attendance_date >= $1::date)
               AND ($2::date IS NULL OR a.attendance_date <= $2::date)
             ORDER BY a.attendance_date DESC, s.register_number`,
            [from || null, to || null]
        );
        const lines = [["Student ID", "Student Name", "Department", "Room Number", "Attendance Date", "Attendance Time", "Status"],
            ...rows.map((r) => [r.register_number, r.name, r.department, r.room_number, r.day, r.time, r.status])];
        res.type("text/csv").attachment("hostelhub-attendance.csv")
            .send("\uFEFF" + lines.map((line) => line.map(cell).join(",")).join("\r\n"));
    } catch (error) {
        console.log(error.message);
        res.status(500).json({ message: "Unable to export attendance" });
    }
});

module.exports = router;
