require("dotenv").config();
const fs = require("fs");
const path = require("path");
const pool = require("./db");

pool.query(fs.readFileSync(path.join(__dirname, "migrations/001_attendance_sync.sql"), "utf8"))
    .then(() => console.log("attendance_sync table is ready"))
    .catch((error) => { console.error("Migration failed:", error.message); process.exitCode = 1; })
    .finally(() => pool.end());
