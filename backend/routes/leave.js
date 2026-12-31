
const express = require("express");
const router = express.Router();
const crypto = require("crypto");

const pool = require("../db");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");


// Student Leave Request
router.post(
    "/request",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const {
                leave_type,
                reason,
                from_date,
                to_date
            } = req.body;

            const studentId = req.user.studentId;

            if (!leave_type || !reason || !from_date || !to_date) {
                return res.status(400).json({
                    message: "All fields are required"
                });
            }

            const validTypes = ["HOME", "MEDICAL", "HOLIDAY"];

            if (!validTypes.includes(leave_type)) {
                return res.status(400).json({
                    message: "Invalid leave type"
                });
            }

            if (
                isNaN(Date.parse(from_date)) ||
                isNaN(Date.parse(to_date)) ||
                to_date < from_date
            ) {
                return res.status(400).json({
                    message: "Invalid leave dates"
                });
            }

            const result = await pool.query(
                `INSERT INTO leaves
                (student_id, leave_type, reason, from_date, to_date)
                VALUES ($1, $2, $3, $4, $5)
                RETURNING *`,
                [studentId, leave_type, reason, from_date, to_date]
            );

            res.status(201).json({
                message: "Leave request submitted successfully",
                leave: result.rows[0]
            });

        } catch (error) {
            console.error("Leave Request Error:", error.message);

            res.status(500).json({
                message: "Failed to submit leave request"
            });
        }
    }
);


// Warden - View Pending Leave Requests
router.get(
    "/pending",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    l.id,
                    s.name,
                    s.register_number,
                    s.room_number,
                    l.leave_type,
                    l.reason,
                    l.from_date,
                    l.to_date,
                    l.status,
                    l.created_at
                 FROM leaves l
                 JOIN students s
                 ON l.student_id = s.id
                 WHERE l.status = 'PENDING'
                 ORDER BY l.created_at DESC`
            );

            res.json({
                message: "Pending leave requests fetched successfully",
                pending_leaves: result.rows
            });

        } catch (error) {
            console.error("Pending Leave Error:", error.message);

            res.status(500).json({
                message: "Failed to fetch pending leave requests"
            });
        }
    }
);


// Warden - Approve or Reject Leave
router.patch(
    "/decision/:id",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const leaveId = req.params.id;
            const { status } = req.body;

            if (!["APPROVED", "REJECTED"].includes(status)) {
                return res.status(400).json({
                    message: "Status must be APPROVED or REJECTED"
                });
            }

            const existingLeave = await pool.query(
                `SELECT * FROM leaves WHERE id = $1`,
                [leaveId]
            );

            if (existingLeave.rows.length === 0) {
                return res.status(404).json({
                    message: "Leave request not found"
                });
            }

            if (existingLeave.rows[0].status !== "PENDING") {
                return res.status(400).json({
                    message: "Leave request already processed"
                });
            }

            // Generate secure QR token only when approved
            const qrToken =
                status === "APPROVED"
                    ? crypto.randomBytes(32).toString("hex")
                    : null;

            const result = await pool.query(
                `UPDATE leaves
                 SET status = $1,
                     approved_by = $2,
                     qr_token = $3
                 WHERE id = $4
                 RETURNING *`,
                [status, req.user.userId, qrToken, leaveId]
            );

            res.json({
                message: `Leave request ${status.toLowerCase()} successfully`,
                leave: result.rows[0]
            });

        } catch (error) {
            console.error("Leave Decision Error:", error.message);

            res.status(500).json({
                message: "Failed to process leave request"
            });
        }
    }
);


// Student - View Leave History
router.get(
    "/history",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const studentId = req.user.studentId;

            const result = await pool.query(
                `SELECT
                    id,
                    leave_type,
                    reason,
                    from_date,
                    to_date,
                    status,
                    approved_by,
                    created_at,
                    qr_token
                 FROM leaves
                 WHERE student_id = $1
                 ORDER BY created_at DESC`,
                [studentId]
            );

            res.json({
                message: "Leave history fetched successfully",
                leave_history: result.rows
            });

        } catch (error) {
            console.error("Leave History Error:", error.message);

            res.status(500).json({
                message: "Failed to fetch leave history"
            });
        }
    }
);

// Warden - View All Leave History
router.get(
    "/warden/history",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    l.id,
                    s.name,
                    s.register_number,
                    s.room_number,
                    l.leave_type,
                    l.reason,
                    l.from_date,
                    l.to_date,
                    l.status,
                    l.approved_by,
                    l.created_at
                 FROM leaves l
                 JOIN students s
                 ON l.student_id = s.id
                 WHERE l.status IN ('APPROVED', 'REJECTED')
                 ORDER BY l.created_at DESC`
            );

            res.json({
                message: "Warden leave history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.error("Warden Leave History Error:", error.message);

            res.status(500).json({
                message: "Failed to fetch warden leave history"
            });
        }
    }
);
module.exports = router;
