const cron = require("node-cron");
const pool = require("../db");
const { syncSoon } = require("../sheets");

// Run every day at 10 PM (Indian time)
cron.schedule("0 22 * * *", async () => {
    console.log("Starting automatic ABSENT marking...");

    try {
        const result = await pool.query(`
            INSERT INTO attendance
            (
                student_id,
                attendance_date,
                marked_at,
                latitude,
                longitude,
                status
            )
            SELECT
                s.id,
                (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
                CURRENT_TIMESTAMP,
                NULL,
                NULL,
                'ABSENT'
            FROM students s
            WHERE s.is_active = TRUE
            AND NOT EXISTS (
                SELECT 1
                FROM leaves l
                WHERE l.student_id = s.id
                AND l.status = 'APPROVED'
                AND (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                    BETWEEN l.from_date AND l.to_date
            )
            AND NOT EXISTS (
                SELECT 1
                FROM outpasses o
                WHERE o.student_id = s.id
                AND o.status = 'APPROVED'
                AND o.returned_at IS NULL
                AND o.departure_time <= CURRENT_TIMESTAMP
                AND o.expected_return_time > CURRENT_TIMESTAMP
            )
            AND NOT EXISTS (
                SELECT 1
                FROM attendance a
                WHERE a.student_id = s.id
                AND a.attendance_date =
                    (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            )
            ON CONFLICT DO NOTHING
            RETURNING student_id;
        `);

        console.log(
            `${result.rowCount} students marked ABSENT`
        );
        syncSoon();

    } catch (error) {
        console.log("Automatic attendance error:", error.message);
    }
}, {
    timezone: "Asia/Kolkata"
});

console.log("Attendance scheduler initialized");