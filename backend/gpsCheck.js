// Sanity checks on a location reading. They deter simple spoofing but cannot prove a location.
const MAX_ACCURACY_M = Number(process.env.GPS_MAX_ACCURACY_M) || 60;
const MAX_AGE_MS = 2 * 60 * 1000;
const MAX_SPEED_KMH = 150;
const lastSeen = new Map();

function metres(a, b) {
    const rad = (d) => (d * Math.PI) / 180;
    const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
        Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) *
        Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
    return 12742000 * Math.asin(Math.sqrt(h));
}

function gpsCheck(req, res, next) {
    const { latitude, longitude, accuracy, timestamp } = req.body || {};
    const reject = (message) => {
        console.warn(`GPS attempt rejected: user ${req.user.userId}: ${message}`);
        return res.status(400).json({ message });
    };

    if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite)) {
        return reject("Location details are incomplete. Refresh the app and try again.");
    }
    if (accuracy <= 0 || accuracy > MAX_ACCURACY_M) {
        return reject(`GPS signal is weak (±${Math.round(accuracy)} m). Move to an open area and try again.`);
    }
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        return reject("Invalid location coordinates.");
    }
    const age = Date.now() - timestamp;
    if (age > MAX_AGE_MS || age < -MAX_AGE_MS) {
        return reject("Location reading is old or your phone time is wrong. Try again.");
    }

    const key = `${req.user.demo ? "demo" : "real"}:${req.user.userId}`;
    const previous = lastSeen.get(key);
    const now = { latitude, longitude, at: Date.now() };

    if (previous) {
        const distance = metres(previous, now);
        const hours = Math.max(now.at - previous.at, 1000) / 3600000;
        if (distance > 1000 && distance / 1000 / hours > MAX_SPEED_KMH) {
            return reject("Unusual location jump detected. Wait a few minutes or contact your warden.");
        }
    }
    // Only a reading that ends in saved attendance is remembered
    res.on("finish", () => {
        if (res.statusCode === 201) lastSeen.set(key, now);
    });
    next();
}

module.exports = gpsCheck;
module.exports.metres = metres;
