const test = require("node:test");
const assert = require("node:assert");
const { db, serve, sign, activeUser } = require("./helpers");

// 9 PM India time, inside the attendance window
const NINE_PM = Date.parse("2026-12-30T15:30:00Z");
const hostel = { latitude: 11.115048, longitude: 77.034905 };

test("GPS distance calculation", () => {
    const { metres } = require("../gpsCheck");
    assert.strictEqual(metres(hostel, hostel), 0);
    const north = metres(hostel, { ...hostel, latitude: hostel.latitude + 0.001 });
    assert.ok(north > 105 && north < 117, String(north));
});

test("attendance validation, duplicates and rejected readings", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: NINE_PM });
    t.mock.method(console, "warn", () => {});
    let saved = false;
    db.answer = (sql) => {
        if (sql.includes("FROM users")) return activeUser;
        if (sql.includes("INSERT INTO attendance\n")) {
            const rows = saved ? [] : [{ id: 1 }];
            saved = true;
            return { rows };
        }
        return { rows: [] };
    };
    const app = await serve("/api/attendance", require("../routes/attendance"));
    const token = sign({ userId: 5, studentId: 2, role: "STUDENT" });
    const mark = (body) => app.call("POST", "/api/attendance/mark",
        { ...hostel, accuracy: 10, timestamp: Date.now(), ...body }, token);

    assert.strictEqual((await mark({ accuracy: 500 })).status, 400);
    assert.strictEqual((await mark({ latitude: 95 })).status, 400);
    assert.strictEqual((await mark({ timestamp: Date.now() - 600000 })).status, 400);
    assert.strictEqual((await mark({ latitude: 13.08 })).status, 403);
    // The rejected far reading must not block the next valid one
    assert.strictEqual((await mark({})).status, 201);
    assert.strictEqual((await mark({})).status, 409);
    // A jump right after a saved reading is flagged
    const jump = await mark({ latitude: 13.08 });
    assert.strictEqual(jump.status, 400);
    assert.match(jump.text, /jump/);
    app.close();
});
