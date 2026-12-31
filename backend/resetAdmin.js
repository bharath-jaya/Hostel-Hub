// Put this file in backend/ and run: node resetAdmin.js
require("dotenv").config();
const bcrypt = require("bcryptjs");
const readline = require("readline/promises");
const pool = require("./db");

async function main() {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
        const { rows: admins } = await pool.query("SELECT email, is_active FROM users WHERE role = 'ADMIN'");
        console.log("Existing admin accounts:", admins.length ? admins : "none");

        const email = (await rl.question("Admin email: ")).trim();
        const password = await rl.question("New password (8+ characters): ");
        if (!email || password.length < 8) throw new Error("Enter an email and at least 8 characters.");
        const hash = await bcrypt.hash(password, 12);

        const { rows: [user] } = await pool.query("SELECT id, role FROM users WHERE email = $1", [email]);
        if (user && user.role !== "ADMIN") throw new Error("That email belongs to a non-admin account.");

        if (user) {
            await pool.query("UPDATE users SET password_hash = $1, is_active = TRUE WHERE id = $2", [hash, user.id]);
            console.log("Admin password reset.");
        } else {
            const username = (await rl.question("Username: ")).trim();
            await pool.query(
                "INSERT INTO users (username, email, password_hash, role) VALUES ($1, $2, $3, 'ADMIN')",
                [username, email, hash]
            );
            console.log("Admin account created.");
        }
    } catch (error) {
        console.log("Error:", error.message);
    } finally {
        rl.close();
        await pool.end();
    }
}

main();
