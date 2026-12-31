
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const pool = require("./db");

const { verifyToken, authorizeRoles } =
    require("./middleware/authMiddleware");

const authRoutes = require("./routes/auth");
const attendanceRoutes = require("./routes/attendance");
const gateRoutes = require("./routes/gate");
const outpassRoutes = require("./routes/outpass");
const leaveRoutes = require("./routes/leave");
const studentRoutes = require("./routes/students");
const adminRoutes = require("./routes/admin");
const wardenPasswordRoutes = require("./routes/wardenPasswords");

const app = express();

// Render runs behind a proxy; this gives the real client address
app.set("trust proxy", 1);

// Allowed websites come from CORS_ORIGINS (comma separated)
const allowedOrigins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

if (allowedOrigins.length === 0) {
    console.warn("CORS_ORIGINS is not set: requests from any website are allowed");
    app.use(cors());
} else {
    // The Android app uses https://localhost
    app.use(cors({ origin: [...allowedOrigins, "https://localhost", "capacitor://localhost"] }));
}
app.use(express.json());

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/reports/attendance", require("./routes/reports"));

app.use("/api/attendance", attendanceRoutes);
app.use("/api/gate", gateRoutes);
app.use("/api/outpass", outpassRoutes);
app.use("/api/leave", leaveRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/warden/passwords", wardenPasswordRoutes);

// Home
app.get("/", (req, res) => {
    res.send("Smart Hostel Management System API Running");
});

// Student Dashboard - STUDENT only
app.get(
    "/api/student/dashboard",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const studentId = req.user.studentId;

            const [
                studentResult,
                attendanceResult,
                outpassResult,
                gateResult
            ] = await Promise.all([

                // 1. Student Profile
                pool.query(
                    `SELECT id, name, register_number,
                            department, room_number
                     FROM students
                     WHERE id = $1`,
                    [studentId]
                ),

                // 2. Today's Attendance
                pool.query(
                    `SELECT status, marked_at
                     FROM attendance
                     WHERE student_id = $1
                     AND attendance_date =
                         (NOW() AT TIME ZONE 'Asia/Kolkata')::date`,
                    [studentId]
                ),

                // 3. Recent Outpass Requests
                pool.query(
                    `SELECT id, reason, destination,
                            departure_time, expected_return_time,
                            status, returned_at
                     FROM outpasses
                     WHERE student_id = $1
                     ORDER BY created_at DESC
                     LIMIT 5`,
                    [studentId]
                ),

                // 4. Recent Gate Movements
                pool.query(
                    `SELECT movement_type, movement_time
                     FROM gate_logs
                     WHERE student_id = $1
                     ORDER BY movement_time DESC, id DESC
                     LIMIT 5`,
                    [studentId]
                )
            ]);

            if (studentResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Student not found"
                });
            }

            res.json({
                message: "Student dashboard fetched successfully",
                dashboard: {
                    profile: studentResult.rows[0],
                    today_attendance:
                        attendanceResult.rows[0] || null,
                    recent_outpasses: outpassResult.rows,
                    recent_gate_movements: gateResult.rows
                }
            });

        } catch (error) {
            console.error("Student Dashboard Error:", error.message);

            res.status(500).json({
                message: "Failed to fetch student dashboard"
            });
        }
    }
);

// Attendance placeholder
app.get("/attendance", (req, res) => {
    res.send("Attendance List");
});

// Leave placeholder
app.get("/leave", (req, res) => {
    res.send("Leave Request");
});

// Outpass placeholder
app.get("/outpasses", (req, res) => {
    res.send("Outpass Request");
});

// Warden Dashboard - WARDEN only
app.get(
    "/api/warden/dashboard",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const [
                students,
                attendance,
                pendingOutpasses,
                approvedOutpasses,
                pendingLeaves,
                outsideStudents,
                recentMovements
            ] = await Promise.all([

                // Total students
                pool.query(`
                    SELECT COUNT(*) AS total_students
                    FROM students WHERE is_active = TRUE
                `),

                // Today's attendance
                pool.query(`
                    SELECT
                        COUNT(*) FILTER (
                            WHERE status = 'PRESENT'
                        ) AS present_count,
                        COUNT(*) FILTER (
                            WHERE status = 'ABSENT'
                        ) AS absent_count
                    FROM attendance
                    WHERE attendance_date =
                    (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                `),

                // Pending outpasses
                pool.query(`
                    SELECT COUNT(*) AS pending_count
                    FROM outpasses
                    WHERE status = 'PENDING'
                `),

                // Approved outpasses
                pool.query(`
                    SELECT COUNT(*) AS approved_count
                    FROM outpasses
                    WHERE status = 'APPROVED'
                `),

                // Pending leaves
                pool.query(`
                    SELECT COUNT(*) AS pending_count
                    FROM leaves
                    WHERE status = 'PENDING'
                `),

                // Students currently outside
                pool.query(`
                    SELECT COUNT(*) AS outside_count
                    FROM (
                        SELECT DISTINCT ON (student_id)
                            student_id,
                            movement_type
                        FROM gate_logs
                        ORDER BY
                            student_id,
                            movement_time DESC,
                            id DESC
                    ) latest
                    WHERE movement_type = 'OUT'
                `),

                // Recent gate movements
                pool.query(`
                    SELECT
                        g.id,
                        s.name,
                        s.register_number,
                        g.movement_type,
                        g.movement_time
                    FROM gate_logs g
                    JOIN students s
                        ON g.student_id = s.id
                    ORDER BY
                        g.movement_time DESC,
                        g.id DESC
                    LIMIT 5
                `)
            ]);

            res.json({
                message: "Warden dashboard fetched successfully",

                dashboard: {
                    total_students:
                        Number(students.rows[0].total_students),

                    present_count:
                        Number(attendance.rows[0].present_count),

                    absent_count:
                        Number(attendance.rows[0].absent_count),

                    pending_outpasses:
                        Number(pendingOutpasses.rows[0].pending_count),

                    approved_outpasses:
                        Number(approvedOutpasses.rows[0].approved_count),

                    pending_leaves:
                        Number(pendingLeaves.rows[0].pending_count),

                    students_outside:
                        Number(outsideStudents.rows[0].outside_count),

                    recent_movements:
                        recentMovements.rows
                }
            });

        } catch (error) {
            console.log("Warden Dashboard Error:", error.message);

            res.status(500).json({
                message: "Unable to fetch warden dashboard"
            });
        }
    }
);

// Security Dashboard - SECURITY only
app.get(
    "/api/security/dashboard",
    verifyToken,
    authorizeRoles("SECURITY"),
    async (req, res) => {
        try {
            const [
                totalStudents,
                latestMovements,
                todayMovements,
                insideStudents,
                outsideStudents
            ] = await Promise.all([

                // 1. Total Students
                pool.query(
                    `SELECT COUNT(*) AS total_students
                     FROM students WHERE is_active = TRUE`
                ),

                // 2. Recent 5 Gate Movements
                pool.query(
                    `SELECT
                        g.id,
                        s.name,
                        s.register_number,
                        s.room_number,
                        g.movement_type,
                        g.movement_time
                     FROM gate_logs g
                     JOIN students s ON s.id = g.student_id
                     ORDER BY g.movement_time DESC, g.id DESC
                     LIMIT 5`
                ),

                // 3. Today's IN and OUT Count
                pool.query(
                    `SELECT
                        COUNT(*) FILTER (
                            WHERE movement_type = 'IN'
                        ) AS today_in,
                        COUNT(*) FILTER (
                            WHERE movement_type = 'OUT'
                        ) AS today_out
                     FROM gate_logs
                     WHERE movement_time >=
                        (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                     AND movement_time <
                        ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + INTERVAL '1 day')`
                ),

                // 4. Students Currently Inside
                pool.query(
                    `SELECT COUNT(*) AS inside_students
                     FROM (
                        SELECT DISTINCT ON (student_id)
                            student_id, movement_type
                        FROM gate_logs
                        ORDER BY student_id,
                                 movement_time DESC, id DESC
                     ) latest
                     WHERE movement_type = 'IN'`
                ),

                // 5. Students Currently Outside
                pool.query(
                    `SELECT COUNT(*) AS outside_students
                     FROM (
                        SELECT DISTINCT ON (student_id)
                            student_id, movement_type
                        FROM gate_logs
                        ORDER BY student_id,
                                 movement_time DESC, id DESC
                     ) latest
                     WHERE movement_type = 'OUT'`
                )
            ]);

            res.json({
                message: "Security dashboard fetched successfully",
                dashboard: {
                    total_students:
                        Number(totalStudents.rows[0].total_students),

                    inside_students:
                        Number(insideStudents.rows[0].inside_students),

                    outside_students:
                        Number(outsideStudents.rows[0].outside_students),

                    today_in:
                        Number(todayMovements.rows[0].today_in),

                    today_out:
                        Number(todayMovements.rows[0].today_out),

                    recent_movements:
                        latestMovements.rows
                }
            });

        } catch (error) {
            console.error("Security Dashboard Error:", error.message);

            res.status(500).json({
                message: "Failed to fetch security dashboard"
            });
        }
    }
);

// Daily 10 PM ABSENT marking
require("./jobs/attendanceJobs");

// Start server
const PORT = process.env.PORT || 3000;

// Retry unsynced attendance every 5 minutes
setInterval(() => require("./sheets").syncSoon(), 5 * 60 * 1000).unref();

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
