// Creates or resets the demo schema. Real tables are only read for their structure.
require("dotenv").config();
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const pool = require("./db");
const { DEMO_SCHEMA: S, DEMO_ACCOUNTS } = require("./demo");

async function seed() {
    const password = process.env.DEMO_PASSWORD;
    if (!password || password.length < 8) throw new Error("Set DEMO_PASSWORD (8+ characters) in .env");

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(`DROP SCHEMA IF EXISTS ${S} CASCADE`);
        await client.query(`CREATE SCHEMA ${S}`);

        const tables = await client.query(
            `SELECT table_name FROM information_schema.tables
             WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`
        );
        for (const { table_name: t } of tables.rows) {
            await client.query(`CREATE TABLE ${S}."${t}" (LIKE public."${t}" INCLUDING ALL)`);
        }

        // Give the demo tables their own ID counters
        const serials = await client.query(
            `SELECT table_name, column_name FROM information_schema.columns
             WHERE table_schema = $1 AND column_default LIKE 'nextval(%'`, [S]
        );
        for (const { table_name: t, column_name: c } of serials.rows) {
            const seq = `${S}."${t}_${c}_seq"`;
            await client.query(`CREATE SEQUENCE ${seq}`);
            await client.query(`ALTER TABLE ${S}."${t}" ALTER COLUMN "${c}" SET DEFAULT nextval('${seq}')`);
        }

        await client.query(`SET LOCAL search_path TO ${S}`);
        const hash = await bcrypt.hash(password, 12);
        const names = ["Demo Student", "Sample Student A", "Sample Student B", "Sample Student C"];
        const ids = [];
        for (let i = 0; i < names.length; i++) {
            const r = await client.query(
                `INSERT INTO students (name, register_number, department, room_number, age, email)
                 VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
                [names[i], `DEMO00${i + 1}`, "ECE", `D-10${i + 1}`, 20,
                 i === 0 ? DEMO_ACCOUNTS.student : `sample${i}@demo.hostelhub.test`]
            );
            ids.push(r.rows[0].id);
        }

        const addUser = (name, email, role, studentId) => client.query(
            `INSERT INTO users (username, email, password_hash, role, student_id)
             VALUES ($1, $2, $3, $4, $5)`, [name, email, hash, role, studentId]
        );
        await addUser("Demo Student", DEMO_ACCOUNTS.student, "STUDENT", ids[0]);
        await addUser("Demo Warden", DEMO_ACCOUNTS.warden, "WARDEN", null);

        for (let day = 1; day <= 5; day++) {
            for (const [i, id] of ids.entries()) {
                await client.query(
                    `INSERT INTO attendance (student_id, attendance_date, status)
                     VALUES ($1, CURRENT_DATE - $2::int, $3)`,
                    [id, day, (day + i) % 4 === 0 ? "ABSENT" : "PRESENT"]
                );
            }
        }

        const outpass = (id, status, place, days) => client.query(
            `INSERT INTO outpasses (student_id, reason, destination, departure_time,
                                    expected_return_time, status, qr_token)
             VALUES ($1, 'Demo request', $2, NOW() + make_interval(days => $3),
                     NOW() + make_interval(days => $3, hours => 4), $4, $5)`,
            [id, place, days, status, status === "APPROVED" ? crypto.randomBytes(32).toString("hex") : null]
        );
        await outpass(ids[0], "APPROVED", "City Library", 1);
        await outpass(ids[1], "PENDING", "Bus Stand", 1);
        await outpass(ids[2], "PENDING", "Book Store", 2);

        for (const id of [ids[0], ids[3]]) {
            await client.query(
                `INSERT INTO leaves (student_id, leave_type, from_date, to_date, reason, status)
                 VALUES ($1, 'HOME', CURRENT_DATE + 3, CURRENT_DATE + 4, 'Demo leave', 'PENDING')`, [id]
            );
        }
        for (const [id, type, hours] of [[ids[0], "OUT", 30], [ids[0], "IN", 27], [ids[2], "OUT", 2]]) {
            await client.query(
                `INSERT INTO gate_logs (student_id, movement_type, movement_time)
                 VALUES ($1, $2, NOW() - make_interval(hours => $3))`, [id, type, hours]
            );
        }

        await client.query("COMMIT");
        console.log("Demo data ready in schema", S);
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

seed()
    .catch((error) => { console.error("Demo setup failed:", error.message); process.exitCode = 1; })
    .finally(() => pool.end());
