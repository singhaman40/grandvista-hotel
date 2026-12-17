
const express = require("express");
const cors = require("cors");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");
const db = require("./db");

// =====================================
// IMPORT ROUTES
// =====================================

const menuRoutes = require("./menu");
const orderRoutes = require("./orders");
const kitchenRoutes = require("./kitchen");
const tableRoutes = require("./tables");
const feedbackRoutes = require("./feedback");

// ADMIN AUTHENTICATION
const {
    adminAuthRouter,
    requireAdmin
} = require("./adminAuth");

// =====================================
// VALIDATE ROUTES
// =====================================

const routes = {
    menuRoutes,
    orderRoutes,
    kitchenRoutes,
    tableRoutes,
    feedbackRoutes
};

for (const [name, route] of Object.entries(routes)) {

    if (typeof route !== "function") {
        throw new Error(
            `${name} is not a valid Express Router. Check its module.exports.`
        );
    }
}

if (
    typeof adminAuthRouter !== "function" ||
    typeof requireAdmin !== "function"
) {
    throw new Error(
        "Admin authentication is invalid. Check adminAuth.js."
    );
}

// =====================================
// INITIALIZE EXPRESS
// =====================================

const app = express();
const server = http.createServer(app);

app.set("trust proxy", 1);

// =====================================
// SOCKET.IO
// =====================================

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
    }
});

app.set("io", io);

// =====================================
// MIDDLEWARE
// =====================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =====================================
// ADMIN LOGIN ROUTES
// =====================================

// Login, session check and logout stay public.
// Protected routes are checked separately below.
app.use("/api/admin", adminAuthRouter);

// =====================================
// MENU ACCESS CONTROL
// =====================================

// Customers can access only available menu items.
// All other menu operations require admin login.

function protectMenuRoutes(req, res, next) {

    const routePath =
        (req.path || "/").replace(/\/+$/, "") || "/";

    if (
        req.method === "GET" &&
        routePath === "/available"
    ) {
        return next();
    }

    return requireAdmin(req, res, next);
}

// =====================================
// ORDER ACCESS CONTROL
// =====================================

// Customers can place orders without admin login.
// All other order operations require admin login.

function protectOrderRoutes(req, res, next) {

    const routePath =
        (req.path || "/").replace(/\/+$/, "") || "/";

    if (
        req.method === "POST" &&
        routePath === "/"
    ) {
        return next();
    }

    return requireAdmin(req, res, next);
}

// =====================================
// FEEDBACK ACCESS CONTROL
// =====================================

// Customers can submit feedback.
// Viewing/managing feedback requires admin login.

function protectFeedbackRoutes(req, res, next) {

    const routePath =
        (req.path || "/").replace(/\/+$/, "") || "/";

    if (
        req.method === "POST" &&
        routePath === "/"
    ) {
        return next();
    }

    return requireAdmin(req, res, next);
}

// =====================================
// APPLY API SECURITY
// =====================================

app.use("/api/menu", protectMenuRoutes);
app.use("/api/orders", protectOrderRoutes);
app.use("/api/kitchen", requireAdmin);
app.use("/api/tables", requireAdmin);
app.use("/api/feedback", protectFeedbackRoutes);

// =====================================
// FRONTEND
// =====================================

app.use(express.static(__dirname));

// =====================================
// QR CODE FOLDER
// =====================================

const qrFolder = path.join(__dirname, "qrcodes");

if (!fs.existsSync(qrFolder)) {
    fs.mkdirSync(qrFolder, { recursive: true });
}

app.use("/qrcodes", express.static(qrFolder));

// =====================================
// HOME ROUTE
// =====================================

app.get("/", (req, res) => {

    res.send("GrandVista Hotel Backend Running!");

});

// =====================================
// DATABASE TEST - ADMIN ONLY
// =====================================

app.get("/api/test-db", requireAdmin, async (req, res) => {

    try {

        const result = await db.query(
            "SELECT current_database()"
        );

        res.json({
            message: "PostgreSQL Connected Successfully!",
            database: result.rows[0].current_database
        });

    } catch (error) {

        console.error("Database Error:", error.message);

        res.status(500).json({
            error: error.message
        });

    }

});

// =====================================
// API ROUTES
// =====================================

// Access control middleware is already applied above.

app.use("/api/menu", menuRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/kitchen", kitchenRoutes);
app.use("/api/tables", tableRoutes);
app.use("/api/feedback", feedbackRoutes);

// =====================================
// SOCKET CONNECTION
// =====================================

io.on("connection", (socket) => {

    console.log("Dashboard connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Dashboard disconnected:", socket.id);
    });

});

// =====================================
// 404 API HANDLER
// =====================================

app.use("/api", (req, res) => {

    res.status(404).json({
        error: "API route not found"
    });

});

// =====================================
// GLOBAL ERROR HANDLER
// =====================================

app.use((error, req, res, next) => {

    console.error("Server Error:", error);

    res.status(500).json({
        error: "Internal Server Error"
    });

});

// =====================================
// START SERVER
// =====================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {

    console.log(`GrandVista running on port ${PORT}`);

});
