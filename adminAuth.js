
const express = require("express");
const crypto = require("crypto");
const { promisify } = require("util");

const router = express.Router();
const scrypt = promisify(crypto.scrypt);

const COOKIE_NAME = "grandvista_admin_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS = 8;

const failedLogins = new Map();

// ============================================
// ENVIRONMENT CONFIGURATION
// ============================================

function getConfig() {
    return {
        username: process.env.ADMIN_USERNAME || "",
        passwordHash: process.env.ADMIN_PASSWORD_HASH || "",
        sessionSecret: process.env.ADMIN_SESSION_SECRET || ""
    };
}

// ============================================
// READ COOKIE
// ============================================

function readCookie(req, name) {
    const header = req.headers.cookie || "";

    for (const part of header.split(";")) {
        const index = part.indexOf("=");

        if (index < 0) continue;

        const key = part.slice(0, index).trim();

        if (key === name) {
            try {
                return decodeURIComponent(
                    part.slice(index + 1).trim()
                );
            } catch {
                return "";
            }
        }
    }

    return "";
}

// ============================================
// SIGN SESSION TOKEN
// ============================================

function signPayload(payload, secret) {
    const encoded = Buffer
        .from(JSON.stringify(payload))
        .toString("base64url");

    const signature = crypto
        .createHmac("sha256", secret)
        .update(encoded)
        .digest("base64url");

    return `${encoded}.${signature}`;
}

// ============================================
// VERIFY SESSION TOKEN
// ============================================

function verifySessionToken(token, secret, username) {

    if (!token || !secret || !username) {
        return false;
    }

    const parts = token.split(".");

    if (parts.length !== 2) {
        return false;
    }

    const [encoded, receivedSignature] = parts;

    const expectedSignature = crypto
        .createHmac("sha256", secret)
        .update(encoded)
        .digest("base64url");

    const received = Buffer.from(receivedSignature);
    const expected = Buffer.from(expectedSignature);

    if (
        received.length !== expected.length ||
        !crypto.timingSafeEqual(received, expected)
    ) {
        return false;
    }

    try {
        const payload = JSON.parse(
            Buffer.from(encoded, "base64url").toString("utf8")
        );

        return (
            payload.sub === username &&
            Number(payload.exp) > Math.floor(Date.now() / 1000)
        );

    } catch {
        return false;
    }
}

// ============================================
// SET SESSION COOKIE
// ============================================

function setSessionCookie(res, token) {

    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(token)}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
        `Max-Age=${SESSION_TTL_SECONDS}`
    ];

    if (process.env.NODE_ENV === "production") {
        parts.push("Secure");
    }

    res.setHeader("Set-Cookie", parts.join("; "));
}

// ============================================
// CLEAR SESSION COOKIE
// ============================================

function clearSessionCookie(res) {

    const parts = [
        `${COOKIE_NAME}=`,
        "Path=/",
        "HttpOnly",
        "SameSite=Strict",
        "Max-Age=0"
    ];

    if (process.env.NODE_ENV === "production") {
        parts.push("Secure");
    }

    res.setHeader("Set-Cookie", parts.join("; "));
}

// ============================================
// VERIFY PASSWORD - FIXED
// ============================================

async function verifyPassword(password, encodedHash) {

    const match = /^scrypt:([a-f0-9]{32,128}):([a-f0-9]{128})$/i
        .exec(encodedHash || "");

    if (!match) {
        return false;
    }

    // IMPORTANT:
    // Original hash generation used the hexadecimal salt
    // as a normal UTF-8 string, not as a decoded hex Buffer.

    const salt = match[1];
    const expected = Buffer.from(match[2], "hex");

    const actual = await scrypt(
        String(password),
        salt,
        expected.length
    );

    return (
        actual.length === expected.length &&
        crypto.timingSafeEqual(actual, expected)
    );
}

// ============================================
// LOGIN ATTEMPT LIMIT
// ============================================

function getAttemptState(ip) {

    const now = Date.now();

    let state = failedLogins.get(ip);

    if (
        !state ||
        now - state.startedAt > LOGIN_WINDOW_MS
    ) {
        state = {
            count: 0,
            startedAt: now
        };

        failedLogins.set(ip, state);
    }

    return state;
}

// ============================================
// CHECK ADMIN AUTHENTICATION
// ============================================

function isAdminAuthenticated(req) {

    const config = getConfig();

    const token = readCookie(
        req,
        COOKIE_NAME
    );

    return verifySessionToken(
        token,
        config.sessionSecret,
        config.username
    );
}

// ============================================
// ADMIN MIDDLEWARE
// ============================================

function requireAdmin(req, res, next) {

    if (isAdminAuthenticated(req)) {
        return next();
    }

    res.setHeader("Cache-Control", "no-store");

    return res.status(401).json({
        error: "Admin login required. Please sign in again."
    });
}

// ============================================
// ADMIN LOGIN
// ============================================

router.post("/login", async (req, res) => {

    res.setHeader("Cache-Control", "no-store");

    const config = getConfig();

    if (
        !config.username ||
        !config.passwordHash ||
        !config.sessionSecret
    ) {
        return res.status(503).json({
            error: "Admin login is not configured on the server."
        });
    }

    const ip =
        req.ip ||
        req.socket?.remoteAddress ||
        "unknown";

    const attemptState = getAttemptState(ip);

    if (attemptState.count >= MAX_FAILED_LOGINS) {

        const retrySeconds = Math.max(
            1,
            Math.ceil(
                (
                    LOGIN_WINDOW_MS -
                    (Date.now() - attemptState.startedAt)
                ) / 1000
            )
        );

        res.setHeader(
            "Retry-After",
            String(retrySeconds)
        );

        return res.status(429).json({
            error: "Too many login attempts. Please try again later."
        });
    }

    const username = String(
        req.body?.username || ""
    ).trim();

    const password = String(
        req.body?.password || ""
    );

    let passwordOK = false;

    try {

        if (
            username === config.username &&
            password.length > 0
        ) {
            passwordOK = await verifyPassword(
                password,
                config.passwordHash
            );
        }

    } catch (error) {

        console.error(
            "Admin password verification error:",
            error.message
        );
    }

    if (
        username !== config.username ||
        !passwordOK
    ) {

        attemptState.count++;

        return res.status(401).json({
            error: "Invalid username or password."
        });
    }

    failedLogins.delete(ip);

    const now = Math.floor(Date.now() / 1000);

    const token = signPayload({
        sub: config.username,
        iat: now,
        exp: now + SESSION_TTL_SECONDS
    }, config.sessionSecret);

    setSessionCookie(res, token);

    return res.json({
        authenticated: true,
        username: config.username,
        expiresIn: SESSION_TTL_SECONDS
    });
});

// ============================================
// CHECK ADMIN SESSION
// ============================================

router.get("/session", (req, res) => {

    res.setHeader("Cache-Control", "no-store");

    const config = getConfig();

    const authenticated = isAdminAuthenticated(req);

    return res.json({
        authenticated,
        username: authenticated
            ? config.username
            : null
    });
});

// ============================================
// ADMIN LOGOUT
// ============================================

router.post("/logout", (req, res) => {

    clearSessionCookie(res);

    res.setHeader("Cache-Control", "no-store");

    return res.json({
        message: "Signed out successfully."
    });
});

// ============================================
// EXPORT ROUTER AND MIDDLEWARE
// ============================================

module.exports = {
    adminAuthRouter: router,
    requireAdmin
};
