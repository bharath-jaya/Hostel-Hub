// Demo sessions use their own PostgreSQL schema, so they never touch real records
const { AsyncLocalStorage } = require("async_hooks");

const context = new AsyncLocalStorage();
const DEMO_SCHEMA = "hostelhub_demo";
const DEMO_ACCOUNTS = {
    student: "student@demo.hostelhub.test",
    warden: "warden@demo.hostelhub.test"
};

const demoEnabled = () =>
    process.env.DEMO_ENABLED === "true" && Boolean(process.env.DEMO_PASSWORD);

// The only changes a demo user may make (inside the demo schema)
const ALLOWED_WRITES = {
    STUDENT: [/^\/api\/attendance\/mark$/, /^\/api\/(outpass|leave)\/request$/],
    WARDEN: [/^\/api\/(outpass|leave)\/decision\/\d+$/]
};

function demoRequestAllowed(user, req) {
    if (!demoEnabled() || !ALLOWED_WRITES[user.role]) return false;
    if (req.method === "GET") return true;
    const path = req.originalUrl.split("?")[0].replace(/\/$/, "");
    return ALLOWED_WRITES[user.role].some((pattern) => pattern.test(path));
}

function demoLoginContext(req, res, next) {
    const email = String(req.body?.email || "");
    if (demoEnabled() && Object.values(DEMO_ACCOUNTS).includes(email)) {
        return context.run(true, next);
    }
    next();
}

module.exports = { context, DEMO_SCHEMA, DEMO_ACCOUNTS, demoEnabled, demoRequestAllowed, demoLoginContext };
