const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db");
const { verifyToken, authorizeRoles } = require("../middleware/authMiddleware");

const router = express.Router();

// Strictly Warden-only (and requires must_change_password = FALSE via verifyToken)
router.use(verifyToken, authorizeRoles("WARDEN"));

const ALLOWED_ROLES = ["STUDENT", "WARDEN", "SECURITY"];

function parsePositiveInt(value) {
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : null;
}

// GET /api/warden/passwords/users
// Search and list STUDENT, WARDEN, and SECURITY accounts (never ADMIN)
router.get("/users", async (req, res) => {
    try {
        const search = req.query.search ? String(req.query.search).trim() : "";
        const roleFilter = req.query.role ? String(req.query.role).trim().toUpperCase() : "ALL";

        if (!["ALL", ...ALLOWED_ROLES].includes(roleFilter)) {
            return res.status(400).json({
                message: "Role filter must be ALL, STUDENT, WARDEN, or SECURITY"
            });
        }

        const conditions = [`u.role IN ('STUDENT', 'WARDEN', 'SECURITY')`];
        const params = [];

        if (roleFilter !== "ALL") {
            params.push(roleFilter);
            conditions.push(`u.role = $${params.length}`);
        }

        if (search) {
            params.push(`%${search}%`);
            const idx = params.length;
            conditions.push(
                `(u.username ILIKE $${idx}
                  OR u.email ILIKE $${idx}
                  OR COALESCE(s.name, '') ILIKE $${idx}
                  OR COALESCE(s.register_number, '') ILIKE $${idx})`
            );
        }

        const whereClause = `WHERE ${conditions.join(" AND ")}`;

        const [usersResult, summaryResult] = await Promise.all([
            pool.query(
                `SELECT
                    u.id,
                    u.username,
                    u.email,
                    u.role,
                    u.is_active,
                    u.must_change_password,
                    s.name AS student_name,
                    s.register_number,
                    s.department,
                    s.room_number
                 FROM users u
                 LEFT JOIN students s
                    ON u.student_id = s.id AND u.role = 'STUDENT'
                 ${whereClause}
                 ORDER BY
                    CASE u.role
                        WHEN 'STUDENT' THEN 1
                        WHEN 'WARDEN' THEN 2
                        WHEN 'SECURITY' THEN 3
                    END,
                    COALESCE(s.name, u.username) ASC`,
                params
            ),
            pool.query(`
                SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (WHERE role = 'STUDENT')::int AS students,
                    COUNT(*) FILTER (WHERE role = 'WARDEN')::int AS wardens,
                    COUNT(*) FILTER (WHERE role = 'SECURITY')::int AS security,
                    COUNT(*) FILTER (WHERE must_change_password = TRUE)::int AS pending_password_changes
                FROM users
                WHERE role IN ('STUDENT', 'WARDEN', 'SECURITY')
            `)
        ]);

        res.json({
            message: "Manageable accounts fetched successfully",
            users: usersResult.rows,
            summary: summaryResult.rows[0]
        });
    } catch (error) {
        console.error("Warden Password Users Fetch Error:", error.message);
        res.status(500).json({
            message: "Unable to fetch user accounts"
        });
    }
});

// PATCH /api/warden/passwords/:id/reset
// Reset password for STUDENT, WARDEN, or SECURITY (never ADMIN, never self)
router.patch("/:id/reset", async (req, res) => {
    try {
        const targetUserId = parsePositiveInt(req.params.id);
        if (!targetUserId) {
            return res.status(400).json({
                message: "Invalid user ID"
            });
        }

        // Block self-reset
        if (targetUserId === req.user.userId) {
            return res.status(400).json({
                message: "You cannot reset your own password here."
            });
        }

        const { temporaryPassword, confirmPassword } = req.body;

        if (!temporaryPassword || typeof temporaryPassword !== "string") {
            return res.status(400).json({
                message: "Temporary password is required"
            });
        }

        if (temporaryPassword.length < 8) {
            return res.status(400).json({
                message: "Temporary password must contain at least 8 characters"
            });
        }

        if (confirmPassword !== undefined && temporaryPassword !== confirmPassword) {
            return res.status(400).json({
                message: "Temporary passwords do not match"
            });
        }

        const existing = await pool.query(
            `SELECT id, username, email, role
             FROM users
             WHERE id = $1`,
            [targetUserId]
        );

        if (existing.rows.length === 0) {
            return res.status(404).json({
                message: "User account not found"
            });
        }

        const targetUser = existing.rows[0];

        // Explicitly block ADMIN password resets
        if (targetUser.role === "ADMIN" || !ALLOWED_ROLES.includes(targetUser.role)) {
            return res.status(403).json({
                message: "Password resets for ADMIN accounts are not allowed."
            });
        }

        const hashedPassword = await bcrypt.hash(temporaryPassword, 12);

        const updateResult = await pool.query(
            `UPDATE users
             SET password_hash = $1,
                 must_change_password = TRUE
             WHERE id = $2 AND role IN ('STUDENT', 'WARDEN', 'SECURITY')
             RETURNING id, username, email, role, must_change_password`,
            [hashedPassword, targetUserId]
        );

        if (updateResult.rowCount !== 1) {
            return res.status(403).json({
                message: "Unable to reset password for this account"
            });
        }

        res.json({
            message: `Temporary password set for ${targetUser.username}. User must change password on next login.`,
            user: updateResult.rows[0]
        });
    } catch (error) {
        console.error("Warden Password Reset Error:", error.message);
        res.status(500).json({
            message: "Unable to reset user password"
        });
    }
});

module.exports = router;
