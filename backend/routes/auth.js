const { context, demoEnabled, demoLoginContext, DEMO_ACCOUNTS } = require("../demo");

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const { verifyTokenAllowPasswordChange } = require("../middleware/authMiddleware");

const router = express.Router();

// Block password guessing: 5 wrong tries, then wait 15 minutes
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

// LOGIN
// Block repeated wrong passwords: 10 failures per email and IP in 15 minutes
const failedLogins = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function limitLogin(req, res, next) {
    const key = `${req.ip}|${String(req.body?.email || "").trim().toLowerCase()}`;
    const now = Date.now();

    for (const [k, v] of failedLogins) {
        if (v.resetAt <= now) failedLogins.delete(k);
    }

    const entry = failedLogins.get(key);

    if (entry && entry.count >= 10) {
        return res.status(429).json({
            success: false,
            message: "Too many failed attempts. Try again in 15 minutes."
        });
    }

    res.on("finish", () => {
        if (res.statusCode === 401) {
            const current = failedLogins.get(key) || { count: 0, resetAt: now + LOGIN_WINDOW_MS };
            current.count += 1;
            failedLogins.set(key, current);
        } else if (res.statusCode === 200) {
            failedLogins.delete(key);
        }
    });

    next();
}

router.post("/login", demoLoginContext, limitLogin, async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const key = `${req.ip}|${String(email).trim().toLowerCase()}`;
        let attempt = loginAttempts.get(key);

        if (!attempt || Date.now() > attempt.resetAt) {
            attempt = { count: 0, resetAt: Date.now() + LOCK_MS };
            loginAttempts.set(key, attempt);
        }

        if (attempt.count >= MAX_ATTEMPTS) {
            return res.status(429).json({
                message: "Too many wrong attempts. Try again after 15 minutes."
            });
        }

        attempt.count += 1;

        // Find user and active statuses
        const result = await pool.query(
            `SELECT users.*, users.is_active AS user_is_active, students.is_active
             FROM users
             LEFT JOIN students ON users.student_id = students.id
             WHERE users.email = $1`,
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const user = result.rows[0];

        // Verify password
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        // Correct password: clear the counter
        loginAttempts.delete(key);

        // Block deactivated user accounts (ADMIN, WARDEN, SECURITY, or linked STUDENT)
        if (user.user_is_active === false) {
            return res.status(403).json({
                message: "Your account is inactive. Please contact the administrator."
            });
        }

        // Block vacated students
        if (user.role === "STUDENT" && user.is_active !== true) {
            return res.status(403).json({
                message: "Your hostel account is inactive. Please contact the warden."
            });
        }

        // Generate JWT
        const token = jwt.sign(
            {
                userId: user.id,
                role: user.role,
                studentId: user.student_id,
                demo: context.getStore() === true
            },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                studentId: user.student_id,
                mustChangePassword: user.must_change_password === true,
                demo: context.getStore() === true
            }
        });

    } catch (error) {
        console.log(error.message);

        res.status(500).json({
            message: "Login failed"
        });
    }
});


// Public demo credentials, only when the demo is switched on
router.get("/demo", (req, res) => {
    if (!demoEnabled()) return res.json({ enabled: false });
    const account = (email) => ({ email, password: process.env.DEMO_PASSWORD });
    res.json({
        enabled: true,
        student: account(DEMO_ACCOUNTS.student),
        warden: account(DEMO_ACCOUNTS.warden)
    });
});


// CHANGE PASSWORD (used for mandatory first-login / temporary password change)
router.post("/change-password", verifyTokenAllowPasswordChange, async (req, res) => {
    try {
        const { newPassword, confirmPassword } = req.body;
        const userId = req.user.userId;

        if (!newPassword || !confirmPassword) {
            return res.status(400).json({
                message: "New password and confirmation are required"
            });
        }

        if (typeof newPassword !== "string" || newPassword.length < 8) {
            return res.status(400).json({
                message: "New password must contain at least 8 characters"
            });
        }

        if (newPassword !== confirmPassword) {
            return res.status(400).json({
                message: "Passwords do not match"
            });
        }

        const userResult = await pool.query(
            `SELECT id, username, email, role, student_id, password_hash, must_change_password
             FROM users
             WHERE id = $1`,
            [userId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                message: "User account not found"
            });
        }

        const user = userResult.rows[0];

        // Require the new password to differ from the current/temporary password
        const isSamePassword = await bcrypt.compare(newPassword, user.password_hash);
        if (isSamePassword) {
            return res.status(400).json({
                message: "New password must be different from your current temporary password"
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 12);

        const updateResult = await pool.query(
            `UPDATE users
             SET password_hash = $1,
                 must_change_password = FALSE
             WHERE id = $2
             RETURNING id, username, email, role, student_id, must_change_password`,
            [hashedPassword, userId]
        );

        const updatedUser = updateResult.rows[0];

        // Issue a fresh JWT with the exact same payload structure
        const token = jwt.sign(
            {
                userId: updatedUser.id,
                role: updatedUser.role,
                studentId: updatedUser.student_id
            },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            message: "Password changed successfully",
            token,
            user: {
                id: updatedUser.id,
                username: updatedUser.username,
                email: updatedUser.email,
                role: updatedUser.role,
                studentId: updatedUser.student_id,
                mustChangePassword: updatedUser.must_change_password === true
            }
        });
    } catch (error) {
        console.error("Change Password Error:", error.message);
        res.status(500).json({
            message: "Unable to change password"
        });
    }
});

module.exports = router;
