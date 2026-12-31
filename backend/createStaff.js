
require("dotenv").config();

const bcrypt = require("bcryptjs");
const pool = require("./db");
const readline = require("readline/promises");
const { stdin, stdout } = require("process");

async function createStaff() {
    const rl = readline.createInterface({ input: stdin, output: stdout });

    try {
        const username = await rl.question("Enter username: ");
        const email = await rl.question("Enter email: ");
        const password = await rl.question("Enter password: ");
        const role = (await rl.question("Enter role (WARDEN/SECURITY): "))
            .trim()
            .toUpperCase();

        if (!["WARDEN", "SECURITY"].includes(role)) {
            console.log("Invalid role. Use WARDEN or SECURITY.");
            return;
        }

        if (password.length < 8) {
            console.log("Password must contain at least 8 characters.");
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users (username, email, password_hash, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, username, email, role`,
            [username, email, hashedPassword, role]
        );

        console.log("Staff account created successfully!");
        console.log(result.rows[0]);

    } catch (error) {
        if (error.code === "23505") {
            console.log("Username or email already exists.");
        } else {
            console.log("Error:", error.message);
        }
    } finally {
        rl.close();
        await pool.end();
    }
}

createStaff();
