
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const path = require("path");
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

// =====================================
// INITIALIZE EXPRESS
// =====================================

const app = express();
const server = http.createServer(app);

// =====================================
// SOCKET.IO
// =====================================

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
    }
});

// Make Socket.IO accessible in routes
app.set("io", io);

// =====================================
// MIDDLEWARE
// =====================================

app.use(cors());
app.use(express.json());

// =====================================
// FRONTEND
// =====================================

app.use(express.static(path.join(__dirname)));

// =====================================
// QR CODE IMAGES
// =====================================

app.use(
    "/qrcodes",
    express.static(path.join(__dirname, "qrcodes"))
);

// =====================================
// HOME ROUTE
// =====================================

app.get("/", (req, res) => {
    res.send("GrandVista Hotel Backend Running!");
});

// =====================================
// MENU API
// =====================================

app.use("/api/menu", menuRoutes);

// =====================================
// ORDERS API
// =====================================

app.use("/api/orders", orderRoutes);

// =====================================
// KITCHEN API
// =====================================

app.use("/api/kitchen", kitchenRoutes);

// =====================================
// RESTAURANT TABLES API
// =====================================

app.use("/api/tables", tableRoutes);

// =====================================
// CUSTOMER FEEDBACK API
// =====================================

app.use("/api/feedback", feedbackRoutes);

// =====================================
// DATABASE TEST API
// =====================================

app.get("/api/test-db", async (req, res) => {
    try {
        const result = await db.query(
            "SELECT current_database()"
        );

        res.json({
            message: "PostgreSQL Connected Successfully!",
            database: result.rows[0].current_database
        });

    } catch (error) {
        console.error(
            "Database Error:",
            error.message
        );

        res.status(500).json({
            error: error.message
        });
    }
});

// =====================================
// SOCKET CONNECTION
// =====================================

io.on("connection", (socket) => {

    console.log(
        "Dashboard connected:",
        socket.id
    );

    socket.on("disconnect", () => {

        console.log(
            "Dashboard disconnected:",
            socket.id
        );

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
// START SERVER
// =====================================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {

    console.log(
        `GrandVista running at http://localhost:${PORT}`
    );

});
