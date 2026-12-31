
const express = require("express");
const router = express.Router();
const crypto = require("crypto");

const pool = require("../db");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// POST /api/outpass/request
// Student submits an outpass request
router.post(
    "/request",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const {
                reason,
                destination,
                departure_time,
                expected_return_time
            } = req.body;

            const studentId = req.user.studentId;

            if (
                !reason ||
                !destination ||
                !departure_time ||
                !expected_return_time
            ) {
                return res.status(400).json({
                    message: "All fields are required"
                });
            }

            if (
                new Date(expected_return_time) <=
                new Date(departure_time)
            ) {
                return res.status(400).json({
                    message: "Return time must be after departure time"
                });
            }

            const departure = new Date(departure_time);

            if (
                Number.isNaN(departure.getTime()) ||
                Number.isNaN(new Date(expected_return_time).getTime())
            ) {
                return res.status(400).json({
                    message: "Invalid date or time"
                });
            }

            // Allow 5 minutes for filling the form
            if (departure.getTime() < Date.now() - 5 * 60 * 1000) {
                return res.status(400).json({
                    message: "Departure time cannot be in the past"
                });
            }

            const result = await pool.query(
                `INSERT INTO outpasses
                (
                    student_id,
                    reason,
                    destination,
                    departure_time,
                    expected_return_time,
                    status
                )
                VALUES ($1, $2, $3, $4, $5, 'PENDING')
                RETURNING *`,
                [
                    studentId,
                    reason,
                    destination,
                    departure_time,
                    expected_return_time
                ]
            );

            res.status(201).json({
                message: "Outpass request submitted successfully",
                outpass: result.rows[0]
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to submit outpass request"
            });
        }
    }
);


// GET /api/outpass/pending
// Warden views pending requests
router.get(
    "/pending",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    o.id,
                    o.student_id,
                    s.name AS student_name,
                    s.register_number,
                    s.room_number,
                    o.reason,
                    o.destination,
                    o.departure_time,
                    o.expected_return_time,
                    o.status,
                    o.created_at
                FROM outpasses o
                JOIN students s
                    ON o.student_id = s.id
                WHERE o.status = 'PENDING'
                ORDER BY o.created_at DESC
            `);

            res.json({
                message: "Pending outpass requests fetched successfully",
                requests: result.rows
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to fetch pending outpass requests"
            });
        }
    }
);


// PATCH /api/outpass/decision/:id
// Warden approves or rejects an outpass
router.patch(
    "/decision/:id",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const { status } = req.body;
            const outpassId = req.params.id;
            const wardenId = req.user.userId;

            if (!["APPROVED", "REJECTED"].includes(status)) {
                return res.status(400).json({
                    message: "Status must be APPROVED or REJECTED"
                });
            }

            const existing = await pool.query(
                `SELECT id, status
                 FROM outpasses
                 WHERE id = $1`,
                [outpassId]
            );

            if (existing.rows.length === 0) {
                return res.status(404).json({
                    message: "Outpass request not found"
                });
            }

            if (existing.rows[0].status !== "PENDING") {
                return res.status(409).json({
                    message: "Outpass request already processed"
                });
            }

            // Generate a secure unique QR token on approval
            const qrToken =
                status === "APPROVED"
                    ? crypto.randomBytes(32).toString("hex")
                    : null;

            const result = await pool.query(
                `UPDATE outpasses
                 SET status = $1,
                     approved_by = $2,
                     qr_token = $3
                 WHERE id = $4
                 RETURNING *`,
                [status, wardenId, qrToken, outpassId]
            );

            res.json({
                message: `Outpass ${status.toLowerCase()} successfully`,
                outpass: result.rows[0]
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to process outpass request"
            });
        }
    }
);


// GET /api/outpass/my-history
// Student views their own outpass history
router.get(
    "/my-history",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const studentId = req.user.studentId;

            const result = await pool.query(
                `SELECT
                    id,
                    reason,
                    destination,
                    departure_time,
                    expected_return_time,
                    status,
                    approved_by,
                    created_at,
                    returned_at,
                    qr_token
                 FROM outpasses
                 WHERE student_id = $1
                 ORDER BY created_at DESC`,
                [studentId]
            );

            res.json({
                message: "Your outpass history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.log("Student Outpass History Error:", error.message);

            res.status(500).json({
                message: "Unable to fetch your outpass history"
            });
        }
    }
);


// GET /api/outpass/history
// Warden views all outpass history
router.get(
    "/history",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    o.id AS outpass_id,
                    s.name AS student_name,
                    s.register_number,
                    s.room_number,
                    o.reason,
                    o.destination,
                    o.departure_time,
                    o.expected_return_time,
                    o.status,
                    o.approved_by,
                    o.created_at,
                    o.returned_at
                FROM outpasses o
                JOIN students s
                    ON o.student_id = s.id
                ORDER BY o.created_at DESC
            `);

            res.json({
                message: "Outpass history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to fetch outpass history"
            });
        }
    }
);

module.exports = router;
