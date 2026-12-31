// Replaces the database with a scripted fake, so tests need no PostgreSQL
const path = require("path");
process.env.JWT_SECRET = "test-secret";

const db = { calls: [], answer: () => ({ rows: [] }) };
db.query = async (sql, params) => { db.calls.push({ sql, params }); return db.answer(sql, params); };
const file = path.join(__dirname, "..", "db.js");
require.cache[file] = { id: file, filename: file, loaded: true, exports: db };

async function serve(mount, router) {
    const express = require("express");
    const app = express();
    app.use(express.json());
    app.use(mount, router);
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const realFetch = globalThis.fetch;
    const call = async (method, url, body, token) => {
        const res = await realFetch(`http://127.0.0.1:${server.address().port}${url}`, {
            method,
            headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
            body: body && JSON.stringify(body)
        });
        const text = await res.text();
        return { status: res.status, text };
    };
    return { call, close: () => server.close() };
}

const sign = (payload) => require("jsonwebtoken").sign(payload, process.env.JWT_SECRET);
const activeUser = { rows: [{ is_active: true, must_change_password: false }] };

module.exports = { db, serve, sign, activeUser };
