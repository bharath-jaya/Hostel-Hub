
const express = require("express");
const router = express.Router();

const pool = require("../db");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// GET /api/gate/student/:register_number
// Search student using register number
router.get(
    "/student/:register_number",
    verifyToken,
    authorizeRoles("SECURITY"),
    async (req, res) => {
        try {
            const { register_number } = req.params;

            const studentResult = await pool.query(
                `SELECT id, name, register_number, department, room_number
                 FROM students
                 WHERE register_number = $1`,
                [register_number]
            );

            if (studentResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Student not found"
                });
            }

            const student = studentResult.rows[0];

            const outpassResult = await pool.query(
                `SELECT id, reason, destination,
                        departure_time, expected_return_time,
                        status, returned_at
                 FROM outpasses
                 WHERE student_id = $1
                 AND status = 'APPROVED'
                 AND returned_at IS NULL
                 ORDER BY departure_time DESC`,
                [student.id]
            );

            res.json({
                message: "Student details fetched successfully",
                student,
                outpasses: outpassResult.rows
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to search student"
            });
        }
    }
);


// POST /api/gate/movement
// Manual IN / OUT movement
router.post(
    "/movement",
    verifyToken,
    authorizeRoles("SECURITY"),
    async (req, res) => {
        const client = await pool.connect();

        try {
            const { student_id, movement_type, outpass_id } = req.body;
            const securityId = req.user.userId;

            if (!student_id || !["IN", "OUT"].includes(movement_type)) {
                return res.status(400).json({
                    message: "Valid student ID and movement type are required"
                });
            }

            await client.query("BEGIN");

            const student = await client.query(
                `SELECT id FROM students
                 WHERE id = $1
                 FOR UPDATE`,
                [student_id]
            );

            if (student.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    message: "Student not found"
                });
            }

            const lastMovement = await client.query(
                `SELECT movement_type, outpass_id
                 FROM gate_logs
                 WHERE student_id = $1
                 ORDER BY movement_time DESC, id DESC
                 LIMIT 1`,
                [student_id]
            );

            if (lastMovement.rows.length > 0) {
                const lastType = lastMovement.rows[0].movement_type;

                if (lastType === movement_type) {
                    await client.query("ROLLBACK");

                    return res.status(409).json({
                        message: `Student is already ${
                            movement_type === "IN" ? "inside" : "outside"
                        } the hostel`
                    });
                }
            }

            let activeOutpassId = null;

            if (movement_type === "OUT") {

                if (!outpass_id) {
                    await client.query("ROLLBACK");

                    return res.status(400).json({
                        message: "Outpass ID is required for OUT movement"
                    });
                }

                const outpass = await client.query(
                    `SELECT id
                     FROM outpasses
                     WHERE id = $1
                     AND student_id = $2
                     AND status = 'APPROVED'
                     AND departure_time <= CURRENT_TIMESTAMP
                     AND expected_return_time > CURRENT_TIMESTAMP
                     AND returned_at IS NULL
                     FOR UPDATE`,
                    [outpass_id, student_id]
                );

                if (outpass.rows.length === 0) {
                    await client.query("ROLLBACK");

                    return res.status(403).json({
                        message: "No valid approved outpass found"
                    });
                }

                activeOutpassId = outpass.rows[0].id;
            }

            // Close only the outpass used for the last OUT
            if (movement_type === "IN") {
                activeOutpassId = lastMovement.rows[0]?.outpass_id ?? null;
            }

            const result = await client.query(
                `INSERT INTO gate_logs
                 (student_id, outpass_id, movement_type, recorded_by)
                 VALUES ($1, $2, $3, $4)
                 RETURNING *`,
                [student_id, activeOutpassId, movement_type, securityId]
            );

            if (movement_type === "IN" && activeOutpassId) {
                await client.query(
                    `UPDATE outpasses
                     SET returned_at = CURRENT_TIMESTAMP
                     WHERE id = $1`,
                    [activeOutpassId]
                );
            }

            await client.query("COMMIT");

            res.status(201).json({
                message: "Gate movement recorded successfully",
                movement: result.rows[0]
            });

        } catch (error) {
            await client.query("ROLLBACK");

            console.log(error.message);

            res.status(500).json({
                message: "Unable to record gate movement"
            });

        } finally {
            client.release();
        }
    }
);


// POST /api/gate/scan
// Security scans approved Outpass or Leave QR
router.post(
    "/scan",
    verifyToken,
    authorizeRoles("SECURITY"),
    async (req, res) => {
        const client = await pool.connect();

        try {
            const { type, token } = req.body;
            const securityId = req.user.userId;

            if (
                !["OUTPASS", "LEAVE"].includes(type) ||
                !token ||
                typeof token !== "string"
            ) {
                return res.status(400).json({
                    message: "Invalid QR code"
                });
            }

            await client.query("BEGIN");

            let pass;
            let studentId;

            if (type === "OUTPASS") {
                const result = await client.query(
                    `SELECT
                        id,
                        student_id,
                        departure_time,
                        expected_return_time,
                        returned_at,
                        (departure_time <= CURRENT_TIMESTAMP
                         AND expected_return_time > CURRENT_TIMESTAMP)
                         AS time_valid
                     FROM outpasses
                     WHERE qr_token = $1
                     AND status = 'APPROVED'
                     FOR UPDATE`,
                    [token]
                );

                if (result.rows.length === 0) {
                    await client.query("ROLLBACK");

                    return res.status(403).json({
                        message: "Invalid or unapproved outpass QR"
                    });
                }

                pass = result.rows[0];
                studentId = pass.student_id;
            }

            if (type === "LEAVE") {
                const result = await client.query(
                    `SELECT
                        id,
                        student_id,
                        from_date,
                        to_date,
                        ((NOW() AT TIME ZONE 'Asia/Kolkata')::date
                         BETWEEN from_date AND to_date)
                        AS date_valid
                     FROM leaves
                     WHERE qr_token = $1
                     AND status = 'APPROVED'
                     FOR UPDATE`,
                    [token]
                );

                if (result.rows.length === 0) {
                    await client.query("ROLLBACK");

                    return res.status(403).json({
                        message: "Invalid or unapproved leave QR"
                    });
                }

                pass = result.rows[0];
                studentId = pass.student_id;
            }

            await client.query(
                `SELECT id FROM students
                 WHERE id = $1
                 FOR UPDATE`,
                [studentId]
            );

            const lastResult = await client.query(
                `SELECT movement_type, outpass_id, leave_id
                 FROM gate_logs
                 WHERE student_id = $1
                 ORDER BY movement_time DESC, id DESC
                 LIMIT 1`,
                [studentId]
            );

            const lastMovement = lastResult.rows[0];

            let movementType = "OUT";

            if (lastMovement?.movement_type === "OUT") {

                const samePass =
                    type === "OUTPASS"
                        ? Number(lastMovement.outpass_id) === Number(pass.id)
                        : Number(lastMovement.leave_id) === Number(pass.id);

                if (!samePass) {
                    await client.query("ROLLBACK");

                    return res.status(409).json({
                        message: "Student is already outside using another pass"
                    });
                }

                movementType = "IN";
            }

            if (movementType === "OUT") {

                if (type === "OUTPASS") {

                    if (pass.returned_at || !pass.time_valid) {
                        await client.query("ROLLBACK");

                        return res.status(403).json({
                            message: "Outpass is expired or already used"
                        });
                    }

                } else {

                    // One leave allows only one OUT
                    const used = await client.query(
                        `SELECT 1 FROM gate_logs
                         WHERE leave_id = $1
                         AND movement_type = 'OUT'
                         LIMIT 1`,
                        [pass.id]
                    );

                    if (used.rows.length > 0) {
                        await client.query("ROLLBACK");

                        return res.status(403).json({
                            message: "Leave QR is already used"
                        });
                    }

                    if (!pass.date_valid) {
                        await client.query("ROLLBACK");

                        return res.status(403).json({
                            message: "Leave is not valid for OUT today"
                        });
                    }
                }
            }

            const movementResult = await client.query(
                `INSERT INTO gate_logs
                 (
                    student_id,
                    outpass_id,
                    leave_id,
                    movement_type,
                    recorded_by
                 )
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING *`,
                [
                    studentId,
                    type === "OUTPASS" ? pass.id : null,
                    type === "LEAVE" ? pass.id : null,
                    movementType,
                    securityId
                ]
            );

            if (movementType === "IN" && type === "OUTPASS") {
                await client.query(
                    `UPDATE outpasses
                     SET returned_at = CURRENT_TIMESTAMP
                     WHERE id = $1`,
                    [pass.id]
                );
            }

            await client.query("COMMIT");

            res.status(201).json({
                message: `Student ${movementType} movement recorded successfully`,
                student_id: studentId,
                pass_type: type,
                movement: movementResult.rows[0]
            });

        } catch (error) {

            await client.query("ROLLBACK");

            console.error("QR Scan Error:", error.message);

            res.status(500).json({
                message: "Unable to process QR scan"
            });

        } finally {
            client.release();
        }
    }
);


// GET /api/gate/my-history
// Student can view only their own gate history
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
                    movement_type,
                    movement_time,
                    outpass_id,
                    leave_id,
                    CASE
                        WHEN outpass_id IS NOT NULL THEN 'OUTPASS'
                        WHEN leave_id IS NOT NULL THEN 'LEAVE'
                        ELSE 'MANUAL'
                    END AS pass_type
                 FROM gate_logs
                 WHERE student_id = $1
                 ORDER BY movement_time DESC, id DESC`,
                [studentId]
            );

            res.json({
                message: "Your gate history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.log("Student Gate History Error:", error.message);

            res.status(500).json({
                message: "Unable to fetch your gate history"
            });
        }
    }
);


// GET /api/gate/history
// Warden and Security can view all gate movements
router.get(
    "/history",
    verifyToken,
    authorizeRoles("SECURITY", "WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    g.id,
                    s.id AS student_id,
                    s.name,
                    s.register_number,
                    g.movement_type,
                    g.outpass_id,
                    g.leave_id,
                    g.recorded_by,
                    g.movement_time,

                    CASE
                        WHEN g.outpass_id IS NOT NULL THEN 'OUTPASS'
                        WHEN g.leave_id IS NOT NULL THEN 'LEAVE'
                        ELSE 'MANUAL'
                    END AS pass_type,

                    COALESCE(
                        o.destination,
                        l.leave_type,
                        'Manual movement'
                    ) AS pass_details

                FROM gate_logs g

                JOIN students s
                    ON g.student_id = s.id

                LEFT JOIN outpasses o
                    ON g.outpass_id = o.id

                LEFT JOIN leaves l
                    ON g.leave_id = l.id

                ORDER BY g.movement_time DESC, g.id DESC
            `);

            res.json({
                message: "Gate movement history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.log("Gate History Error:", error.message);

            res.status(500).json({
                message: "Unable to fetch gate history"
            });
        }
    }
);


module.exports = router;
