const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db");
const { verifyToken, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// Protect every Admin endpoint with JWT verification + ADMIN role authorization
router.use(verifyToken, authorizeRoles("ADMIN"));

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const STAFF_ROLES = ["WARDEN", "SECURITY"];
const OUTPASS_STATUSES = ["PENDING", "APPROVED", "REJECTED", "COMPLETED"];
const LEAVE_STATUSES = ["PENDING", "APPROVED", "REJECTED"];
const LEAVE_TYPES = ["HOME", "MEDICAL", "HOLIDAY"];
const ATTENDANCE_STATUSES = ["PRESENT", "ABSENT"];
const MOVEMENT_TYPES = ["IN", "OUT"];
const PASS_TYPES = ["OUTPASS", "LEAVE", "MANUAL"];

function parsePositiveInt(value) {
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : null;
}

function isValidDateString(value) {
    if (!DATE_REGEX.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed.toISOString().slice(0, 10) === value;
}

function validateDateRange(startDate, endDate) {
    const start = startDate ? String(startDate).trim() : "";
    const end = endDate ? String(endDate).trim() : "";

    if (start && !isValidDateString(start)) {
        return { error: "Invalid startDate format. Use YYYY-MM-DD." };
    }
    if (end && !isValidDateString(end)) {
        return { error: "Invalid endDate format. Use YYYY-MM-DD." };
    }
    if (start && end && start > end) {
        return { error: "startDate cannot be after endDate." };
    }
    return { start: start || null, end: end || null };
}

function isValidEmail(email) {
    return typeof email === "string" && EMAIL_REGEX.test(email.trim());
}

// ============================================================
// DASHBOARD
// GET /api/admin/dashboard
// ============================================================
router.get("/dashboard", async (req, res) => {
    try {
        const [
            studentCounts,
            staffCounts,
            attendanceToday,
            pendingOutpasses,
            pendingLeaves,
            outsideStudents,
            recentMovements
        ] = await Promise.all([
            pool.query(`
                SELECT
                    COUNT(*)::int AS total_students,
                    COUNT(*) FILTER (WHERE is_active = TRUE)::int AS total_active_students,
                    COUNT(*) FILTER (WHERE is_active = FALSE)::int AS total_inactive_students
                FROM students
            `),
            pool.query(`
                SELECT
                    COUNT(*) FILTER (WHERE role = 'WARDEN')::int AS total_wardens,
                    COUNT(*) FILTER (WHERE role = 'WARDEN' AND is_active = TRUE)::int AS active_wardens,
                    COUNT(*) FILTER (WHERE role = 'WARDEN' AND is_active = FALSE)::int AS inactive_wardens,
                    COUNT(*) FILTER (WHERE role = 'SECURITY')::int AS total_security,
                    COUNT(*) FILTER (WHERE role = 'SECURITY' AND is_active = TRUE)::int AS active_security,
                    COUNT(*) FILTER (WHERE role = 'SECURITY' AND is_active = FALSE)::int AS inactive_security
                FROM users
            `),
            pool.query(`
                SELECT
                    COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS today_present,
                    COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS today_absent
                FROM attendance
                WHERE attendance_date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            `),
            pool.query(`
                SELECT COUNT(*)::int AS pending_outpasses
                FROM outpasses
                WHERE status = 'PENDING'
            `),
            pool.query(`
                SELECT COUNT(*)::int AS pending_leaves
                FROM leaves
                WHERE status = 'PENDING'
            `),
            pool.query(`
                SELECT COUNT(*)::int AS students_outside
                FROM (
                    SELECT DISTINCT ON (g.student_id)
                        g.student_id,
                        g.movement_type
                    FROM gate_logs g
                    JOIN students s ON s.id = g.student_id
                    ORDER BY g.student_id, g.movement_time DESC, g.id DESC
                ) latest
                WHERE movement_type = 'OUT'
            `),
            pool.query(`
                SELECT
                    g.id,
                    s.name,
                    s.register_number,
                    s.room_number,
                    s.department,
                    g.movement_type,
                    g.movement_time,
                    CASE
                        WHEN g.outpass_id IS NOT NULL THEN 'OUTPASS'
                        WHEN g.leave_id IS NOT NULL THEN 'LEAVE'
                        ELSE 'MANUAL'
                    END AS pass_type,
                    u.username AS recorded_by_name
                FROM gate_logs g
                JOIN students s ON s.id = g.student_id
                LEFT JOIN users u ON u.id = g.recorded_by
                ORDER BY g.movement_time DESC, g.id DESC
                LIMIT 8
            `)
        ]);

        const sc = studentCounts.rows[0];
        const st = staffCounts.rows[0];
        const at = attendanceToday.rows[0];

        res.json({
            message: "Admin dashboard fetched successfully",
            dashboard: {
                total_students: sc.total_students,
                total_active_students: sc.total_active_students,
                total_inactive_students: sc.total_inactive_students,
                total_wardens: st.total_wardens,
                active_wardens: st.active_wardens,
                inactive_wardens: st.inactive_wardens,
                total_security: st.total_security,
                active_security: st.active_security,
                inactive_security: st.inactive_security,
                today_present: at.today_present,
                today_absent: at.today_absent,
                pending_outpasses: pendingOutpasses.rows[0].pending_outpasses,
                pending_leaves: pendingLeaves.rows[0].pending_leaves,
                students_outside: outsideStudents.rows[0].students_outside,
                recent_movements: recentMovements.rows
            }
        });
    } catch (error) {
        console.error("Admin Dashboard Error:", error.message);
        res.status(500).json({ message: "Unable to fetch admin dashboard" });
    }
});

// ============================================================
// STUDENT MANAGEMENT
// ============================================================

// GET /api/admin/students
// Query params: search, department, status (ALL | ACTIVE | INACTIVE)
router.get("/students", async (req, res) => {
    try {
        const search = req.query.search ? String(req.query.search).trim() : "";
        const department = req.query.department ? String(req.query.department).trim() : "";
        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : "ALL";

        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                message: "Status filter must be ALL, ACTIVE, or INACTIVE"
            });
        }

        const conditions = [];
        const params = [];

        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(s.name ILIKE $${idx} OR s.register_number ILIKE $${idx})`);
        }

        if (department && department.toUpperCase() !== "ALL") {
            params.push(department);
            conditions.push(`LOWER(COALESCE(s.department, '')) = LOWER($${params.length})`);
        }

        if (status === "ACTIVE") {
            conditions.push("s.is_active = TRUE");
        } else if (status === "INACTIVE") {
            conditions.push("s.is_active = FALSE");
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const [studentsResult, departmentsResult, countsResult] = await Promise.all([
            pool.query(
                `SELECT
                    s.id,
                    s.name,
                    s.register_number,
                    s.department,
                    s.room_number,
                    s.age,
                    s.status,
                    s.is_active,
                    u.id AS user_id,
                    u.username,
                    u.email,
                    u.is_active AS account_is_active,
                    u.created_at AS account_created_at
                 FROM students s
                 LEFT JOIN users u ON u.student_id = s.id AND u.role = 'STUDENT'
                 ${whereClause}
                 ORDER BY s.is_active DESC, s.name ASC`,
                params
            ),
            pool.query(`
                SELECT DISTINCT department
                FROM students
                WHERE department IS NOT NULL AND TRIM(department) <> ''
                ORDER BY department ASC
            `),
            pool.query(`
                SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active,
                    COUNT(*) FILTER (WHERE is_active = FALSE)::int AS inactive
                FROM students
            `)
        ]);

        res.json({
            message: "Students fetched successfully",
            students: studentsResult.rows,
            departments: departmentsResult.rows.map((r) => r.department),
            summary: countsResult.rows[0]
        });
    } catch (error) {
        console.error("Admin Fetch Students Error:", error.message);
        res.status(500).json({ message: "Unable to fetch students" });
    }
});

// GET /api/admin/students/:id
router.get("/students/:id", async (req, res) => {
    try {
        const studentId = parsePositiveInt(req.params.id);
        if (!studentId) {
            return res.status(400).json({ message: "Invalid student ID" });
        }

        const result = await pool.query(
            `SELECT
                s.id,
                s.name,
                s.register_number,
                s.department,
                s.room_number,
                s.age,
                s.status,
                s.is_active,
                u.id AS user_id,
                u.username,
                u.email,
                u.is_active AS account_is_active,
                u.created_at AS account_created_at
             FROM students s
             LEFT JOIN users u ON u.student_id = s.id AND u.role = 'STUDENT'
             WHERE s.id = $1`,
            [studentId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Student not found" });
        }

        res.json({
            message: "Student fetched successfully",
            student: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Fetch Single Student Error:", error.message);
        res.status(500).json({ message: "Unable to fetch student details" });
    }
});

// POST /api/admin/students
router.post("/students", async (req, res) => {
    let client;
    try {
        const {
            name,
            registerNumber,
            department,
            roomNumber,
            age,
            email,
            password
        } = req.body;

        if (
            !name?.trim() ||
            !registerNumber?.trim() ||
            !department?.trim() ||
            !email?.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Name, register number, department, email, and password are required"
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address" });
        }

        if (typeof password !== "string" || password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters"
            });
        }

        if (
            age !== undefined && age !== null && age !== "" &&
            (!Number.isInteger(Number(age)) || Number(age) < 1 || Number(age) > 100)
        ) {
            return res.status(400).json({ message: "Please enter a valid age (1–100)" });
        }

        if (
            roomNumber !== undefined && roomNumber !== null && roomNumber !== "" &&
            (!Number.isInteger(Number(roomNumber)) || Number(roomNumber) < 1)
        ) {
            return res.status(400).json({ message: "Please enter a valid room number" });
        }

        const cleanName = name.trim();
        const cleanRegisterNumber = registerNumber.trim();
        const cleanDepartment = department.trim();
        const cleanEmail = email.trim().toLowerCase();
        const cleanRoom = roomNumber === "" || roomNumber == null ? null : Number(roomNumber);
        const cleanAge = age === "" || age == null ? null : Number(age);

        const hashedPassword = await bcrypt.hash(password, 12);

        client = await pool.connect();
        await client.query("BEGIN");

        const studentResult = await client.query(
            `INSERT INTO students
                (name, register_number, department, room_number, age, status, is_active)
             VALUES ($1, $2, $3, $4, $5, 'ACTIVE', TRUE)
             RETURNING id, name, register_number, department, room_number, age, status, is_active`,
            [cleanName, cleanRegisterNumber, cleanDepartment, cleanRoom, cleanAge]
        );

        const student = studentResult.rows[0];

        const userResult = await client.query(
            `INSERT INTO users
                (username, email, password_hash, role, student_id, is_active)
             VALUES ($1, $2, $3, 'STUDENT', $4, TRUE)
             RETURNING id, username, email, role, student_id, is_active, created_at`,
            [cleanRegisterNumber, cleanEmail, hashedPassword, student.id]
        );

        await client.query("COMMIT");

        res.status(201).json({
            message: "Student and login account created successfully",
            student: {
                ...student,
                user_id: userResult.rows[0].id,
                username: userResult.rows[0].username,
                email: userResult.rows[0].email,
                account_is_active: userResult.rows[0].is_active
            }
        });
    } catch (error) {
        if (client) await client.query("ROLLBACK");
        console.error("Admin Create Student Error:", error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Register number, username, or email already exists"
            });
        }

        res.status(500).json({ message: "Unable to create student account" });
    } finally {
        if (client) client.release();
    }
});

// PUT /api/admin/students/:id
router.put("/students/:id", async (req, res) => {
    let client;
    try {
        const studentId = parsePositiveInt(req.params.id);
        if (!studentId) {
            return res.status(400).json({ message: "Invalid student ID" });
        }

        const { name, registerNumber, department, roomNumber, age, email } = req.body;

        if (!name?.trim() || !registerNumber?.trim() || !department?.trim()) {
            return res.status(400).json({
                message: "Name, register number, and department are required"
            });
        }

        if (email !== undefined && email !== null && String(email).trim() !== "" && !isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address" });
        }

        if (
            age !== undefined && age !== null && age !== "" &&
            (!Number.isInteger(Number(age)) || Number(age) < 1 || Number(age) > 100)
        ) {
            return res.status(400).json({ message: "Please enter a valid age (1–100)" });
        }

        if (
            roomNumber !== undefined && roomNumber !== null && roomNumber !== "" &&
            (!Number.isInteger(Number(roomNumber)) || Number(roomNumber) < 1)
        ) {
            return res.status(400).json({ message: "Please enter a valid room number" });
        }

        const cleanName = name.trim();
        const cleanRegisterNumber = registerNumber.trim();
        const cleanDepartment = department.trim();
        const cleanRoom = roomNumber === "" || roomNumber == null ? null : Number(roomNumber);
        const cleanAge = age === "" || age == null ? null : Number(age);
        const cleanEmail = email && String(email).trim() ? String(email).trim().toLowerCase() : null;

        client = await pool.connect();
        await client.query("BEGIN");

        const studentResult = await client.query(
            `UPDATE students
             SET name = $1,
                 register_number = $2,
                 department = $3,
                 room_number = $4,
                 age = $5
             WHERE id = $6
             RETURNING id, name, register_number, department, room_number, age, status, is_active`,
            [cleanName, cleanRegisterNumber, cleanDepartment, cleanRoom, cleanAge, studentId]
        );

        if (studentResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Student not found" });
        }

        const linkedUser = await client.query(
            `SELECT id FROM users WHERE student_id = $1 AND role = 'STUDENT'`,
            [studentId]
        );

        if (linkedUser.rows.length > 0) {
            if (cleanEmail) {
                await client.query(
                    `UPDATE users
                     SET username = $1, email = $2
                     WHERE student_id = $3 AND role = 'STUDENT'`,
                    [cleanRegisterNumber, cleanEmail, studentId]
                );
            } else {
                await client.query(
                    `UPDATE users
                     SET username = $1
                     WHERE student_id = $2 AND role = 'STUDENT'`,
                    [cleanRegisterNumber, studentId]
                );
            }
        }

        await client.query("COMMIT");

        res.json({
            message: "Student details updated successfully",
            student: studentResult.rows[0]
        });
    } catch (error) {
        if (client) await client.query("ROLLBACK");
        console.error("Admin Update Student Error:", error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Register number, username, or email already exists"
            });
        }

        res.status(500).json({ message: "Unable to update student details" });
    } finally {
        if (client) client.release();
    }
});

// Helper for student deactivate / reactivate
async function setStudentActiveState(req, res, isActive) {
    let client;
    try {
        const studentId = parsePositiveInt(req.params.id);
        if (!studentId) {
            return res.status(400).json({ message: "Invalid student ID" });
        }

        client = await pool.connect();
        await client.query("BEGIN");

        const existing = await client.query(
            `SELECT id, name, register_number, is_active FROM students WHERE id = $1`,
            [studentId]
        );

        if (existing.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ message: "Student not found" });
        }

        if (existing.rows[0].is_active === isActive) {
            await client.query("ROLLBACK");
            return res.status(409).json({
                message: isActive
                    ? "Student account is already active"
                    : "Student account is already inactive"
            });
        }

        const studentResult = await client.query(
            `UPDATE students
             SET is_active = $1,
                 status = $2
             WHERE id = $3
             RETURNING id, name, register_number, department, room_number, age, status, is_active`,
            [isActive, isActive ? "ACTIVE" : "VACATED", studentId]
        );

        await client.query(
            `UPDATE users
             SET is_active = $1
             WHERE student_id = $2 AND role = 'STUDENT'`,
            [isActive, studentId]
        );

        await client.query("COMMIT");

        res.json({
            message: isActive
                ? "Student reactivated successfully"
                : "Student deactivated successfully",
            student: studentResult.rows[0]
        });
    } catch (error) {
        if (client) await client.query("ROLLBACK");
        console.error("Admin Update Student Status Error:", error.message);
        res.status(500).json({
            message: isActive
                ? "Unable to reactivate student"
                : "Unable to deactivate student"
        });
    } finally {
        if (client) client.release();
    }
}

router.patch("/students/:id/deactivate", (req, res) => setStudentActiveState(req, res, false));
router.patch("/students/:id/reactivate", (req, res) => setStudentActiveState(req, res, true));

// ============================================================
// STAFF MANAGEMENT (WARDEN & SECURITY ONLY — NO HARD DELETE)
// ============================================================

// GET /api/admin/staff
// Query params: role (ALL | WARDEN | SECURITY), status (ALL | ACTIVE | INACTIVE), search
router.get("/staff", async (req, res) => {
    try {
        const role = req.query.role ? String(req.query.role).trim().toUpperCase() : "ALL";
        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : "ALL";
        const search = req.query.search ? String(req.query.search).trim() : "";

        if (!["ALL", ...STAFF_ROLES].includes(role)) {
            return res.status(400).json({
                message: "Role filter must be ALL, WARDEN, or SECURITY"
            });
        }

        if (!["ALL", "ACTIVE", "INACTIVE"].includes(status)) {
            return res.status(400).json({
                message: "Status filter must be ALL, ACTIVE, or INACTIVE"
            });
        }

        const conditions = [`role IN ('WARDEN', 'SECURITY')`];
        const params = [];

        if (role !== "ALL") {
            params.push(role);
            conditions.push(`role = $${params.length}`);
        }

        if (status === "ACTIVE") {
            conditions.push("is_active = TRUE");
        } else if (status === "INACTIVE") {
            conditions.push("is_active = FALSE");
        }

        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(username ILIKE $${idx} OR email ILIKE $${idx})`);
        }

        const whereClause = `WHERE ${conditions.join(" AND ")}`;

        const [staffResult, countsResult] = await Promise.all([
            pool.query(
                `SELECT id, username, email, role, is_active, created_at
                 FROM users
                 ${whereClause}
                 ORDER BY is_active DESC, role ASC, username ASC`,
                params
            ),
            pool.query(`
                SELECT
                    COUNT(*) FILTER (WHERE role = 'WARDEN')::int AS total_wardens,
                    COUNT(*) FILTER (WHERE role = 'WARDEN' AND is_active = TRUE)::int AS active_wardens,
                    COUNT(*) FILTER (WHERE role = 'WARDEN' AND is_active = FALSE)::int AS inactive_wardens,
                    COUNT(*) FILTER (WHERE role = 'SECURITY')::int AS total_security,
                    COUNT(*) FILTER (WHERE role = 'SECURITY' AND is_active = TRUE)::int AS active_security,
                    COUNT(*) FILTER (WHERE role = 'SECURITY' AND is_active = FALSE)::int AS inactive_security
                FROM users
                WHERE role IN ('WARDEN', 'SECURITY')
            `)
        ]);

        res.json({
            message: "Staff accounts fetched successfully",
            staff: staffResult.rows,
            summary: countsResult.rows[0]
        });
    } catch (error) {
        console.error("Admin Fetch Staff Error:", error.message);
        res.status(500).json({ message: "Unable to fetch staff accounts" });
    }
});

// GET /api/admin/staff/:id
router.get("/staff/:id", async (req, res) => {
    try {
        const staffId = parsePositiveInt(req.params.id);
        if (!staffId) {
            return res.status(400).json({ message: "Invalid staff ID" });
        }

        const result = await pool.query(
            `SELECT id, username, email, role, is_active, created_at
             FROM users
             WHERE id = $1 AND role IN ('WARDEN', 'SECURITY')`,
            [staffId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Staff account not found" });
        }

        res.json({
            message: "Staff account fetched successfully",
            staff: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Fetch Single Staff Error:", error.message);
        res.status(500).json({ message: "Unable to fetch staff account" });
    }
});

// POST /api/admin/staff
router.post("/staff", async (req, res) => {
    try {
        const { username, email, password, role } = req.body;

        if (!username?.trim() || !email?.trim() || !password || !role) {
            return res.status(400).json({
                message: "Username, email, password, and role are required"
            });
        }

        const cleanRole = String(role).trim().toUpperCase();
        if (!STAFF_ROLES.includes(cleanRole)) {
            return res.status(400).json({
                message: "Role must be WARDEN or SECURITY"
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address" });
        }

        if (typeof password !== "string" || password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters"
            });
        }

        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();
        const hashedPassword = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash, role, student_id, is_active)
             VALUES ($1, $2, $3, $4, NULL, TRUE)
             RETURNING id, username, email, role, is_active, created_at`,
            [cleanUsername, cleanEmail, hashedPassword, cleanRole]
        );

        res.status(201).json({
            message: `${cleanRole === "WARDEN" ? "Warden" : "Security"} account created successfully`,
            staff: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Create Staff Error:", error.message);
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Username or email already exists"
            });
        }
        res.status(500).json({ message: "Unable to create staff account" });
    }
});

// PUT /api/admin/staff/:id
router.put("/staff/:id", async (req, res) => {
    try {
        const staffId = parsePositiveInt(req.params.id);
        if (!staffId) {
            return res.status(400).json({ message: "Invalid staff ID" });
        }

        const { username, email, role } = req.body;

        if (!username?.trim() || !email?.trim()) {
            return res.status(400).json({
                message: "Username and email are required"
            });
        }

        if (!isValidEmail(email)) {
            return res.status(400).json({ message: "Please enter a valid email address" });
        }

        const cleanUsername = username.trim();
        const cleanEmail = email.trim().toLowerCase();

        let result;
        if (role !== undefined && role !== null && String(role).trim() !== "") {
            const cleanRole = String(role).trim().toUpperCase();
            if (!STAFF_ROLES.includes(cleanRole)) {
                return res.status(400).json({
                    message: "Role must be WARDEN or SECURITY"
                });
            }

            result = await pool.query(
                `UPDATE users
                 SET username = $1, email = $2, role = $3
                 WHERE id = $4 AND role IN ('WARDEN', 'SECURITY')
                 RETURNING id, username, email, role, is_active, created_at`,
                [cleanUsername, cleanEmail, cleanRole, staffId]
            );
        } else {
            result = await pool.query(
                `UPDATE users
                 SET username = $1, email = $2
                 WHERE id = $3 AND role IN ('WARDEN', 'SECURITY')
                 RETURNING id, username, email, role, is_active, created_at`,
                [cleanUsername, cleanEmail, staffId]
            );
        }

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Staff account not found" });
        }

        res.json({
            message: "Staff details updated successfully",
            staff: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Update Staff Error:", error.message);
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Username or email already exists"
            });
        }
        res.status(500).json({ message: "Unable to update staff details" });
    }
});

// PATCH /api/admin/staff/:id/password
router.patch("/staff/:id/password", async (req, res) => {
    try {
        const staffId = parsePositiveInt(req.params.id);
        if (!staffId) {
            return res.status(400).json({ message: "Invalid staff ID" });
        }

        const { password } = req.body;
        if (!password || typeof password !== "string" || password.length < 8) {
            return res.status(400).json({
                message: "New password must contain at least 8 characters"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `UPDATE users
             SET password_hash = $1,
                 must_change_password = TRUE
             WHERE id = $2 AND role IN ('WARDEN', 'SECURITY')
             RETURNING id, username, email, role, is_active`,
            [hashedPassword, staffId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Staff account not found" });
        }

        res.json({
            message: "Staff password reset successfully",
            staff: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Reset Staff Password Error:", error.message);
        res.status(500).json({ message: "Unable to reset staff password" });
    }
});

// Helper for staff deactivate / reactivate
async function setStaffActiveState(req, res, isActive) {
    try {
        const staffId = parsePositiveInt(req.params.id);
        if (!staffId) {
            return res.status(400).json({ message: "Invalid staff ID" });
        }

        if (staffId === req.user.userId) {
            return res.status(400).json({
                message: "You cannot change the active status of your own account"
            });
        }

        const existing = await pool.query(
            `SELECT id, username, role, is_active
             FROM users
             WHERE id = $1 AND role IN ('WARDEN', 'SECURITY')`,
            [staffId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({ message: "Staff account not found" });
        }

        if (existing.rows[0].is_active === isActive) {
            return res.status(409).json({
                message: isActive
                    ? "Staff account is already active"
                    : "Staff account is already inactive"
            });
        }

        const result = await pool.query(
            `UPDATE users
             SET is_active = $1
             WHERE id = $2 AND role IN ('WARDEN', 'SECURITY')
             RETURNING id, username, email, role, is_active, created_at`,
            [isActive, staffId]
        );

        res.json({
            message: isActive
                ? "Staff account reactivated successfully"
                : "Staff account deactivated successfully",
            staff: result.rows[0]
        });
    } catch (error) {
        console.error("Admin Update Staff Status Error:", error.message);
        res.status(500).json({
            message: isActive
                ? "Unable to reactivate staff account"
                : "Unable to deactivate staff account"
        });
    }
}

router.patch("/staff/:id/deactivate", (req, res) => setStaffActiveState(req, res, false));
router.patch("/staff/:id/reactivate", (req, res) => setStaffActiveState(req, res, true));

// ============================================================
// REPORTS
// ============================================================

// GET /api/admin/reports/summary
router.get("/reports/summary", async (req, res) => {
    try {
        const range = validateDateRange(req.query.startDate, req.query.endDate);
        if (range.error) {
            return res.status(400).json({ message: range.error });
        }

        const buildDateClause = (column, isTimestamp = false) => {
            const conds = [];
            const params = [];
            if (range.start) {
                params.push(range.start);
                conds.push(isTimestamp ? `${column} >= $${params.length}::date` : `${column} >= $${params.length}::date`);
            }
            if (range.end) {
                params.push(range.end);
                conds.push(
                    isTimestamp
                        ? `${column} < ($${params.length}::date + INTERVAL '1 day')`
                        : `${column} <= $${params.length}::date`
                );
            }
            return {
                where: conds.length ? `WHERE ${conds.join(" AND ")}` : "",
                params
            };
        };

        const attFilter = buildDateClause("attendance_date", false);
        const outFilter = buildDateClause("created_at", true);
        const gateFilter = buildDateClause("movement_time", true);

        const leaveConds = [];
        const leaveParams = [];
        if (range.start) {
            leaveParams.push(range.start);
            leaveConds.push(`to_date >= $${leaveParams.length}::date`);
        }
        if (range.end) {
            leaveParams.push(range.end);
            leaveConds.push(`from_date <= $${leaveParams.length}::date`);
        }
        const leaveWhere = leaveConds.length ? `WHERE ${leaveConds.join(" AND ")}` : "";

        const [
            studentsRes,
            staffRes,
            attendanceRes,
            outpassRes,
            leaveRes,
            gateRes,
            deptRes
        ] = await Promise.all([
            pool.query(`
                SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active,
                    COUNT(*) FILTER (WHERE is_active = FALSE)::int AS inactive
                FROM students
            `),
            pool.query(`
                SELECT
                    COUNT(*) FILTER (WHERE role = 'WARDEN')::int AS total_wardens,
                    COUNT(*) FILTER (WHERE role = 'WARDEN' AND is_active = TRUE)::int AS active_wardens,
                    COUNT(*) FILTER (WHERE role = 'SECURITY')::int AS total_security,
                    COUNT(*) FILTER (WHERE role = 'SECURITY' AND is_active = TRUE)::int AS active_security
                FROM users
            `),
            pool.query(
                `SELECT
                    COUNT(*)::int AS total_records,
                    COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present_count,
                    COUNT(*) FILTER (WHERE status = 'ABSENT')::int AS absent_count
                 FROM attendance
                 ${attFilter.where}`,
                attFilter.params
            ),
            pool.query(
                `SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending,
                    COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS approved,
                    COUNT(*) FILTER (WHERE status = 'REJECTED')::int AS rejected,
                    COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS completed
                 FROM outpasses
                 ${outFilter.where}`,
                outFilter.params
            ),
            pool.query(
                `SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending,
                    COUNT(*) FILTER (WHERE status = 'APPROVED')::int AS approved,
                    COUNT(*) FILTER (WHERE status = 'REJECTED')::int AS rejected,
                    COUNT(*) FILTER (WHERE leave_type = 'HOME')::int AS home,
                    COUNT(*) FILTER (WHERE leave_type = 'MEDICAL')::int AS medical,
                    COUNT(*) FILTER (WHERE leave_type = 'HOLIDAY')::int AS holiday
                 FROM leaves
                 ${leaveWhere}`,
                leaveParams
            ),
            pool.query(
                `SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE movement_type = 'IN')::int AS total_in,
                    COUNT(*) FILTER (WHERE movement_type = 'OUT')::int AS total_out,
                    COUNT(*) FILTER (WHERE outpass_id IS NOT NULL)::int AS outpass_movements,
                    COUNT(*) FILTER (WHERE leave_id IS NOT NULL)::int AS leave_movements,
                    COUNT(*) FILTER (WHERE outpass_id IS NULL AND leave_id IS NULL)::int AS manual_movements
                 FROM gate_logs
                 ${gateFilter.where}`,
                gateFilter.params
            ),
            pool.query(`
                SELECT
                    COALESCE(NULLIF(TRIM(department), ''), 'Unspecified') AS department,
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active
                FROM students
                GROUP BY COALESCE(NULLIF(TRIM(department), ''), 'Unspecified')
                ORDER BY total DESC, department ASC
            `)
        ]);

        const att = attendanceRes.rows[0];
        const attendanceRate =
            att.total_records > 0
                ? Number(((att.present_count / att.total_records) * 100).toFixed(1))
                : 0;

        res.json({
            message: "Overall hostel report fetched successfully",
            filters: { startDate: range.start, endDate: range.end },
            summary: {
                students: studentsRes.rows[0],
                staff: staffRes.rows[0],
                attendance: {
                    ...att,
                    attendance_rate: attendanceRate
                },
                outpasses: outpassRes.rows[0],
                leaves: leaveRes.rows[0],
                gate_movements: gateRes.rows[0],
                departments: deptRes.rows
            }
        });
    } catch (error) {
        console.error("Admin Summary Report Error:", error.message);
        res.status(500).json({ message: "Unable to fetch overall hostel report" });
    }
});

// GET /api/admin/reports/attendance
router.get("/reports/attendance", async (req, res) => {
    try {
        const range = validateDateRange(req.query.startDate, req.query.endDate);
        if (range.error) {
            return res.status(400).json({ message: range.error });
        }

        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : "ALL";
        const search = req.query.search ? String(req.query.search).trim() : "";

        if (!["ALL", ...ATTENDANCE_STATUSES].includes(status)) {
            return res.status(400).json({
                message: "Status filter must be ALL, PRESENT, or ABSENT"
            });
        }

        const conditions = [];
        const params = [];

        if (range.start) {
            params.push(range.start);
            conditions.push(`a.attendance_date >= $${params.length}::date`);
        }
        if (range.end) {
            params.push(range.end);
            conditions.push(`a.attendance_date <= $${params.length}::date`);
        }
        if (status !== "ALL") {
            params.push(status);
            conditions.push(`a.status = $${params.length}`);
        }
        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(s.name ILIKE $${idx} OR s.register_number ILIKE $${idx})`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

        const result = await pool.query(
            `SELECT
                a.id,
                a.attendance_date,
                a.marked_at,
                a.status,
                a.latitude,
                a.longitude,
                s.id AS student_id,
                s.name,
                s.register_number,
                s.department,
                s.room_number
             FROM attendance a
             JOIN students s ON s.id = a.student_id
             ${whereClause}
             ORDER BY a.attendance_date DESC, a.marked_at DESC NULLS LAST, s.name ASC`,
            params
        );

        res.json({
            message: "Attendance report fetched successfully",
            records: result.rows
        });
    } catch (error) {
        console.error("Admin Attendance Report Error:", error.message);
        res.status(500).json({ message: "Unable to fetch attendance report" });
    }
});

// GET /api/admin/reports/outpasses
router.get("/reports/outpasses", async (req, res) => {
    try {
        const range = validateDateRange(req.query.startDate, req.query.endDate);
        if (range.error) {
            return res.status(400).json({ message: range.error });
        }

        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : "ALL";
        const search = req.query.search ? String(req.query.search).trim() : "";

        if (!["ALL", ...OUTPASS_STATUSES].includes(status)) {
            return res.status(400).json({
                message: "Status filter must be ALL, PENDING, APPROVED, REJECTED, or COMPLETED"
            });
        }

        const conditions = [];
        const params = [];

        if (range.start) {
            params.push(range.start);
            conditions.push(`o.created_at >= $${params.length}::date`);
        }
        if (range.end) {
            params.push(range.end);
            conditions.push(`o.created_at < ($${params.length}::date + INTERVAL '1 day')`);
        }
        if (status !== "ALL") {
            params.push(status);
            conditions.push(`o.status = $${params.length}`);
        }
        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(s.name ILIKE $${idx} OR s.register_number ILIKE $${idx} OR COALESCE(o.destination, '') ILIKE $${idx})`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

        const result = await pool.query(
            `SELECT
                o.id,
                s.name,
                s.register_number,
                s.department,
                s.room_number,
                o.destination,
                o.reason,
                o.departure_time,
                o.expected_return_time,
                o.returned_at,
                o.status,
                o.created_at,
                u.username AS approved_by_name
             FROM outpasses o
             JOIN students s ON s.id = o.student_id
             LEFT JOIN users u ON u.id = o.approved_by
             ${whereClause}
             ORDER BY o.created_at DESC, o.id DESC`,
            params
        );

        res.json({
            message: "Outpass report fetched successfully",
            records: result.rows
        });
    } catch (error) {
        console.error("Admin Outpass Report Error:", error.message);
        res.status(500).json({ message: "Unable to fetch outpass report" });
    }
});

// GET /api/admin/reports/leaves
router.get("/reports/leaves", async (req, res) => {
    try {
        const range = validateDateRange(req.query.startDate, req.query.endDate);
        if (range.error) {
            return res.status(400).json({ message: range.error });
        }

        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : "ALL";
        const leaveType = req.query.leaveType ? String(req.query.leaveType).trim().toUpperCase() : "ALL";
        const search = req.query.search ? String(req.query.search).trim() : "";

        if (!["ALL", ...LEAVE_STATUSES].includes(status)) {
            return res.status(400).json({
                message: "Status filter must be ALL, PENDING, APPROVED, or REJECTED"
            });
        }
        if (!["ALL", ...LEAVE_TYPES].includes(leaveType)) {
            return res.status(400).json({
                message: "Leave type filter must be ALL, HOME, MEDICAL, or HOLIDAY"
            });
        }

        const conditions = [];
        const params = [];

        if (range.start) {
            params.push(range.start);
            conditions.push(`l.to_date >= $${params.length}::date`);
        }
        if (range.end) {
            params.push(range.end);
            conditions.push(`l.from_date <= $${params.length}::date`);
        }
        if (status !== "ALL") {
            params.push(status);
            conditions.push(`l.status = $${params.length}`);
        }
        if (leaveType !== "ALL") {
            params.push(leaveType);
            conditions.push(`l.leave_type = $${params.length}`);
        }
        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(s.name ILIKE $${idx} OR s.register_number ILIKE $${idx})`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

        const result = await pool.query(
            `SELECT
                l.id,
                s.name,
                s.register_number,
                s.department,
                s.room_number,
                l.leave_type,
                l.reason,
                l.from_date,
                l.to_date,
                l.status,
                l.created_at,
                u.username AS approved_by_name
             FROM leaves l
             JOIN students s ON s.id = l.student_id
             LEFT JOIN users u ON u.id = l.approved_by
             ${whereClause}
             ORDER BY l.created_at DESC, l.id DESC`,
            params
        );

        res.json({
            message: "Leave report fetched successfully",
            records: result.rows
        });
    } catch (error) {
        console.error("Admin Leave Report Error:", error.message);
        res.status(500).json({ message: "Unable to fetch leave report" });
    }
});

// GET /api/admin/reports/gate-movements
router.get("/reports/gate-movements", async (req, res) => {
    try {
        const range = validateDateRange(req.query.startDate, req.query.endDate);
        if (range.error) {
            return res.status(400).json({ message: range.error });
        }

        const movementType = req.query.movementType
            ? String(req.query.movementType).trim().toUpperCase()
            : "ALL";
        const passType = req.query.passType
            ? String(req.query.passType).trim().toUpperCase()
            : "ALL";
        const search = req.query.search ? String(req.query.search).trim() : "";

        if (!["ALL", ...MOVEMENT_TYPES].includes(movementType)) {
            return res.status(400).json({
                message: "Movement type filter must be ALL, IN, or OUT"
            });
        }
        if (!["ALL", ...PASS_TYPES].includes(passType)) {
            return res.status(400).json({
                message: "Pass type filter must be ALL, OUTPASS, LEAVE, or MANUAL"
            });
        }

        const conditions = [];
        const params = [];

        if (range.start) {
            params.push(range.start);
            conditions.push(`g.movement_time >= $${params.length}::date`);
        }
        if (range.end) {
            params.push(range.end);
            conditions.push(`g.movement_time < ($${params.length}::date + INTERVAL '1 day')`);
        }
        if (movementType !== "ALL") {
            params.push(movementType);
            conditions.push(`g.movement_type = $${params.length}`);
        }
        if (passType === "OUTPASS") {
            conditions.push("g.outpass_id IS NOT NULL");
        } else if (passType === "LEAVE") {
            conditions.push("g.leave_id IS NOT NULL");
        } else if (passType === "MANUAL") {
            conditions.push("g.outpass_id IS NULL AND g.leave_id IS NULL");
        }
        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(`(s.name ILIKE $${idx} OR s.register_number ILIKE $${idx})`);
        }

        const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

        const result = await pool.query(
            `SELECT
                g.id,
                s.name,
                s.register_number,
                s.department,
                s.room_number,
                g.movement_type,
                g.movement_time,
                g.outpass_id,
                g.leave_id,
                CASE
                    WHEN g.outpass_id IS NOT NULL THEN 'OUTPASS'
                    WHEN g.leave_id IS NOT NULL THEN 'LEAVE'
                    ELSE 'MANUAL'
                END AS pass_type,
                COALESCE(o.destination, l.leave_type, 'Manual movement') AS pass_details,
                u.username AS recorded_by_name
             FROM gate_logs g
             JOIN students s ON s.id = g.student_id
             LEFT JOIN outpasses o ON o.id = g.outpass_id
             LEFT JOIN leaves l ON l.id = g.leave_id
             LEFT JOIN users u ON u.id = g.recorded_by
             ${whereClause}
             ORDER BY g.movement_time DESC, g.id DESC`,
            params
        );

        res.json({
            message: "Gate movement report fetched successfully",
            records: result.rows
        });
    } catch (error) {
        console.error("Admin Gate Movement Report Error:", error.message);
        res.status(500).json({ message: "Unable to fetch gate movement report" });
    }
});

module.exports = router;
