require("dotenv").config();

// Outpass times are saved as India time, so Node and PostgreSQL must use it too
process.env.TZ = "Asia/Kolkata";

const { Pool } = require("pg");

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
    options: "-c timezone=Asia/Kolkata"
});

pool.on("connect", () => {
    console.log("PostgreSQL Connected Successfully!");
});

pool.on("error", (err) => {
    console.error("Unexpected Database Error:", err.message);
});

const { context, DEMO_SCHEMA } = require("./demo");

// Separate connections that can only see the demo schema
const demoPool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT,
    max: 3,
    options: `-c timezone=Asia/Kolkata -c search_path=${DEMO_SCHEMA}`
});
demoPool.on("error", (err) => {
    console.error("Unexpected Database Error:", err.message);
});

const current = () => (context.getStore() ? demoPool : pool);

module.exports = {
    query: (...args) => current().query(...args),
    connect: () => current().connect(),
    end: () => Promise.all([pool.end(), demoPool.end()])
};