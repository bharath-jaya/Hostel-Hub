const jwt = require("jsonwebtoken");
const pool = require("../db");
const { context, demoRequestAllowed } = require("../demo");

function createTokenVerifier(allowPasswordChange = false) {
    return async function (req, res, next) {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                message: "Access denied. Token required."
            });
        }

        const token = authHeader.split(" ")[1];

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res.status(401).json({
                message: "Invalid or expired token"
            });
        }

        if (decoded.demo && !demoRequestAllowed(decoded, req)) {
            return res.status(403).json({
                message: "This action is disabled in the demo account."
            });
        }

        // Everything after this point reads the demo schema for demo users
        return context.run(decoded.demo === true, async () => {
        try {
            const result = await pool.query(
                `SELECT is_active, must_change_password
                 FROM users
                 WHERE id = $1`,
                [decoded.userId]
            );

            if (result.rows.length === 0) {
                return res.status(401).json({
                    message: "User account not found"
                });
            }

            const dbUser = result.rows[0];

            if (dbUser.is_active === false) {
                return res.status(403).json({
                    message: "Your account is inactive. Please contact the administrator."
                });
            }

            if (!allowPasswordChange && dbUser.must_change_password === true) {
                return res.status(403).json({
                    message: "Password change required before accessing this resource.",
                    code: "PASSWORD_CHANGE_REQUIRED"
                });
            }

            req.user = decoded;
            next();
        } catch (error) {
            console.error("Auth Middleware DB Error:", error.message);
            return res.status(500).json({
                message: "Authentication verification failed"
            });
        }
        });
    };
}

const verifyToken = createTokenVerifier(false);
const verifyTokenAllowPasswordChange = createTokenVerifier(true);

function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: "You do not have permission"
            });
        }

        next();
    };
}

module.exports = {
    verifyToken,
    verifyTokenAllowPasswordChange,
    authorizeRoles
};
