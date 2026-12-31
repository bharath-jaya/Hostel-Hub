const test = require("node:test");
const assert = require("node:assert");
const { db, serve, sign, activeUser } = require("./helpers");

test("login requires email and password", async () => {
    const app = await serve("/api/auth", require("../routes/auth"));
    assert.strictEqual((await app.call("POST", "/api/auth/login", {})).status, 400);
    app.close();
});

test("reports need a Warden or Admin token", async () => {
    db.answer = () => activeUser;
    const app = await serve("/api/reports/attendance", require("../routes/reports"));
    const url = "/api/reports/attendance/export";
    assert.strictEqual((await app.call("GET", url)).status, 401);
    assert.strictEqual((await app.call("GET", url, null, "forged")).status, 401);
    assert.strictEqual((await app.call("GET", url, null, sign({ userId: 1, role: "STUDENT" }))).status, 403);
    app.close();
});

test("demo users are limited on the server", () => {
    process.env.DEMO_ENABLED = "true";
    process.env.DEMO_PASSWORD = "Example-only-1";
    const { demoRequestAllowed } = require("../demo");
    const ask = (role, method, originalUrl) => demoRequestAllowed({ role }, { method, originalUrl });
    assert.ok(ask("STUDENT", "POST", "/api/attendance/mark"));
    assert.ok(ask("WARDEN", "PATCH", "/api/leave/decision/3"));
    assert.ok(!ask("STUDENT", "POST", "/api/auth/change-password"));
    assert.ok(!ask("WARDEN", "PATCH", "/api/students/1/vacate"));
    assert.ok(!ask("WARDEN", "POST", "/api/reports/attendance/retry"));
    assert.ok(!ask("ADMIN", "GET", "/api/admin/students"));
    assert.ok(!ask("SECURITY", "GET", "/api/security/dashboard"));
});
