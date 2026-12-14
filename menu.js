const express = require("express");
const cors = require("cors");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const db = require("./db");

// Import routes
const menuRoutes = require("./menu");
const orderRoutes = require("./orders");
const kitchenRoutes = require("./kitchen");
const tableRoutes = require("./tables");
const feedbackRoutes = require("./feedback");

// Initialize Express
const app = express();
const server = http.createServer(app);

// Socket.IO
const io = new Server(server, {
    cors: {
        origin: "*"
    }
});

// Middleware
app.use(cors());
app.use(express.json());

// Frontend
app.use(express.static(path.join(__dirname)));

// QR Code Images
app.use("/qrcodes", express.static(path.join(__dirname, "qrcodes")));

// Home route
app.get("/", (req, res) => {
    res.send("GrandVista Hotel Backend Running!");
});

// Menu API
app.use("/api/menu", menuRoutes);

// Orders API
app.use("/api/orders", orderRoutes);

// Kitchen API
app.use("/api/kitchen", kitchenRoutes);

// Restaurant Tables API
app.use("/api/tables", tableRoutes);

// Customer Feedback API
app.use("/api/feedback", feedbackRoutes);

// Database test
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
        console.error("Database Error:", error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

// Socket connection
io.on("connection", (socket) => {
    console.log("Dashboard connected:", socket.id);

    socket.on("disconnect", () => {
        console.log("Dashboard disconnected:", socket.id);
    });
});

// 404 API handler
app.use("/api", (req, res) => {
    res.status(404).json({
        error: "API route not found"
    });
});

// Start server
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(
        GrandVista running at http://localhost:${PORT}
    );
});
update
