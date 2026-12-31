const gpsCheck = require("../gpsCheck");
const { syncAfterMark } = require("../sheets");

const express = require("express");
const router = express.Router();

const pool = require("../db");

const {
    verifyToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// HOSTEL BUILDING LOCATION
const HOSTEL_LATITUDE = 11.115048282802297;
const HOSTEL_LONGITUDE = 77.03490552044588;

const GEOFENCE_RADIUS = 100; // metres

// Calculate distance between two GPS coordinates
function calculateDistance(lat1, lon1, lat2, lon2) {
    const earthRadius = 6371000;

    const toRadians = (degrees) => {
        return degrees * (Math.PI / 180);
    };

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) ** 2;

    const c = 2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
    );

    return earthRadius * c;
}


// POST /api/attendance/mark
router.post(
    "/mark",
    verifyToken,
    authorizeRoles("STUDENT"),
    gpsCheck,
    syncAfterMark,
    async (req, res) => {
        try {
            const studentId = req.user.studentId;

            // Check current time in Indian Standard Time
            const now = new Date();

            const currentHour = Number(
                new Intl.DateTimeFormat("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    hourCycle: "h23"
                }).format(now)
            );

            // Allow attendance only between 8 PM and 10 PM
            if (currentHour < 20 || currentHour >= 22) {
                return res.status(403).json({
                    message:
                        "Attendance allowed only between 8 PM and 10 PM"
                });
            }

            // Get GPS coordinates
            const { latitude, longitude } = req.body;

            // Validate coordinates
            if (
                latitude == null ||
                longitude == null ||
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude) ||
                latitude < -90 ||
                latitude > 90 ||
                longitude < -180 ||
                longitude > 180
            ) {
                return res.status(400).json({
                    message: "Valid location coordinates are required"
                });
            }

            // Calculate distance from hostel building
            const distance = calculateDistance(
                latitude,
                longitude,
                HOSTEL_LATITUDE,
                HOSTEL_LONGITUDE
            );

            // Check hostel geofence
            if (distance > GEOFENCE_RADIUS) {
                return res.status(403).json({
                    message:
                        "You are outside the hostel area. Attendance is not allowed.",
                    distance: Math.round(distance),
                    allowed_radius: GEOFENCE_RADIUS
                });
            }

            // Insert attendance into database
            const result = await pool.query(
                `INSERT INTO attendance
                (
                    student_id,
                    attendance_date,
                    marked_at,
                    latitude,
                    longitude,
                    status
                )
                SELECT
                    $1::int,
                    (NOW() AT TIME ZONE 'Asia/Kolkata')::date,
                    CURRENT_TIMESTAMP,
                    $2::numeric,
                    $3::numeric,
                    $4::varchar
                WHERE NOT EXISTS (
                    SELECT 1 FROM attendance
                    WHERE student_id = $1::int
                    AND attendance_date =
                        (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                )
                RETURNING *`,
                [
                    studentId,
                    latitude,
                    longitude,
                    "PRESENT"
                ]
            );

            if (result.rows.length === 0) {
                return res.status(409).json({
                    message:
                        "You have already marked attendance today"
                });
            }

            res.status(201).json({
                message: "Attendance marked successfully",
                distance_from_hostel: Math.round(distance),
                attendance: result.rows[0]
            });

        } catch (error) {
            console.log(error.message);

            if (error.code === "23505") {
                return res.status(409).json({
                    message:
                        "You have already marked attendance today"
                });
            }

            res.status(500).json({
                message: "Attendance failed"
            });
        }
    }
);


// GET /api/attendance/warden
router.get(
    "/warden",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    s.id AS student_id,
                    s.name,
                    s.register_number,
                    s.room_number,
                    a.attendance_date,
                    a.marked_at,
                    a.status
                FROM attendance a
                JOIN students s
                    ON a.student_id = s.id
                ORDER BY a.marked_at DESC
            `);

            res.json({
                message: "Attendance records fetched successfully",
                attendance: result.rows
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to fetch attendance"
            });
        }
    }
);


// GET /api/attendance/summary
router.get(
    "/summary",
    verifyToken,
    authorizeRoles("WARDEN"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    COUNT(*) AS total_students,
                    COUNT(a.id) FILTER (
                        WHERE a.status = 'PRESENT'
                    ) AS present_count,
                    COUNT(a.id) FILTER (
                        WHERE a.status = 'ABSENT'
                    ) AS absent_count
                FROM students s
                LEFT JOIN attendance a
                    ON s.id = a.student_id
                    AND a.attendance_date =
                    (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                WHERE s.is_active = TRUE
            `);

            res.json({
                message: "Attendance summary fetched successfully",
                summary: result.rows[0]
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to fetch attendance summary"
            });
        }
    }
);


// GET /api/attendance/history
router.get(
    "/history",
    verifyToken,
    authorizeRoles("STUDENT"),
    async (req, res) => {
        try {
            const studentId = req.user.studentId;

            const result = await pool.query(
                `SELECT
                    attendance_date,
                    marked_at,
                    status
                 FROM attendance
                 WHERE student_id = $1
                 ORDER BY attendance_date DESC`,
                [studentId]
            );

            res.json({
                message: "Attendance history fetched successfully",
                history: result.rows
            });

        } catch (error) {
            console.log(error.message);

            res.status(500).json({
                message: "Unable to fetch attendance history"
            });
        }
    }
);


module.exports = router;
