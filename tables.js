
const express = require("express");
const router = express.Router();
const db = require("./db");
const QRCode = require("qrcode");
const fs = require("fs");
const path = require("path");

// =====================================
// QR CODE FOLDER
// =====================================

const qrFolder = path.join(__dirname, "qrcodes");

if (!fs.existsSync(qrFolder)) {
    fs.mkdirSync(qrFolder, { recursive: true });
}

// =====================================
// WEBSITE URL
// =====================================

const BASE_URL = (
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "https://grandvista-hotel-5kxd.onrender.com"
).replace(/\/$/, "");

// =====================================
// HELPER: VALIDATE ID
// =====================================

function validId(id) {
    return Number.isInteger(Number(id)) && Number(id) > 0;
}

// =====================================
// HELPER: SOCKET NOTIFICATION
// =====================================

function notifyTableUpdate(req, table) {
    const io = req.app.get("io");

    if (io) {
        io.emit("tablesUpdated", table || {});
    }
}

// =====================================
// GENERATE TABLE QR CODE
// =====================================

async function generateTableQR(table) {

    const safeName = String(table.table_number).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
    );

    const fileName = `${safeName}.png`;
    const filePath = path.join(qrFolder, fileName);

    const menuURL =
        `${BASE_URL}/admin.html?table=${encodeURIComponent(table.table_number)}`;

    await QRCode.toFile(filePath, menuURL, {
        width: 500,
        margin: 2,
        errorCorrectionLevel: "H",
        color: {
            dark: "#171713",
            light: "#FFFFFF"
        }
    });

    const imageURL = `/qrcodes/${fileName}`;

    await db.query(
        `UPDATE restaurant_tables
         SET qr_code = $1
         WHERE id = $2`,
        [imageURL, table.id]
    );

    return imageURL;
}

// =====================================
// GET EXISTING QR OR GENERATE NEW QR
// =====================================

async function getTableQR(table) {

    if (table.qr_code) {

        const fileName = path.basename(table.qr_code);
        const filePath = path.join(qrFolder, fileName);

        if (fs.existsSync(filePath)) {
            return table.qr_code;
        }
    }

    return await generateTableQR(table);
}

// =====================================
// ERROR HANDLER
// =====================================

function handleError(res, error, operation) {

    console.error(`${operation} Error:`, error.message);

    if (error.code === "23505") {
        return res.status(409).json({
            error: "This table number already exists"
        });
    }

    res.status(500).json({
        error: "Something went wrong. Please try again."
    });
}

// =====================================
// GET ACTIVE TABLES
// GET /api/tables
// =====================================

router.get("/", async (req, res) => {

    try {

        const result = await db.query(`
            SELECT *
            FROM restaurant_tables
            WHERE is_active = true
            ORDER BY id
        `);

        const tables = [];

        for (const table of result.rows) {

            const qr_code = await getTableQR(table);

            tables.push({
                ...table,
                qr_code
            });
        }

        res.json(tables);

    } catch (error) {

        handleError(res, error, "Tables GET");

    }
});

// =====================================
// GET ALL TABLES
// GET /api/tables/all
// =====================================

router.get("/all", async (req, res) => {

    try {

        const result = await db.query(`
            SELECT *
            FROM restaurant_tables
            ORDER BY id
        `);

        const tables = [];

        for (const table of result.rows) {

            let qr_code = table.qr_code;

            if (table.is_active) {
                qr_code = await getTableQR(table);
            }

            tables.push({
                ...table,
                qr_code
            });
        }

        res.json(tables);

    } catch (error) {

        handleError(res, error, "Tables ALL GET");

    }
});

// =====================================
// ADD NEW TABLE
// POST /api/tables
// =====================================

router.post("/", async (req, res) => {

    try {

        const table_number = String(
            req.body.table_number || ""
        ).trim();

        const capacity = Number(req.body.capacity);

        if (
            !table_number ||
            !Number.isInteger(capacity) ||
            capacity <= 0
        ) {

            return res.status(400).json({
                error: "Valid table number and capacity are required"
            });

        }

        const result = await db.query(`
            INSERT INTO restaurant_tables
            (table_number, capacity, is_active)
            VALUES ($1, $2, true)
            RETURNING *
        `, [
            table_number,
            capacity
        ]);

        const table = result.rows[0];

        const qr_code = await generateTableQR(table);

        const responseTable = {
            ...table,
            qr_code
        };

        notifyTableUpdate(req, responseTable);

        res.status(201).json({

            message: "Table and QR code created successfully",

            table: responseTable

        });

    } catch (error) {

        handleError(res, error, "Tables POST");

    }
});

// =====================================
// EDIT TABLE
// PUT /api/tables/:id
// =====================================

router.put("/:id", async (req, res) => {

    try {

        const id = Number(req.params.id);

        const table_number = String(
            req.body.table_number || ""
        ).trim();

        const capacity = Number(req.body.capacity);

        if (
            !validId(id) ||
            !table_number ||
            !Number.isInteger(capacity) ||
            capacity <= 0
        ) {

            return res.status(400).json({
                error: "Valid table ID, number and capacity are required"
            });

        }

        const result = await db.query(`
            UPDATE restaurant_tables
            SET
                table_number = $1,
                capacity = $2
            WHERE id = $3
              AND is_active = true
            RETURNING *
        `, [
            table_number,
            capacity,
            id
        ]);

        if (result.rowCount === 0) {

            return res.status(404).json({
                error: "Active table not found"
            });

        }

        const table = result.rows[0];

        const qr_code = await generateTableQR(table);

        const responseTable = {
            ...table,
            qr_code
        };

        notifyTableUpdate(req, responseTable);

        res.json({

            message: "Table updated successfully",

            table: responseTable

        });

    } catch (error) {

        handleError(res, error, "Tables PUT");

    }
});

// =====================================
// DEACTIVATE TABLE
// DELETE /api/tables/:id
// =====================================

router.delete("/:id", async (req, res) => {

    try {

        const id = Number(req.params.id);

        if (!validId(id)) {

            return res.status(400).json({
                error: "Invalid table ID"
            });

        }

        const result = await db.query(`
            UPDATE restaurant_tables
            SET is_active = false
            WHERE id = $1
              AND is_active = true
            RETURNING *
        `, [id]);

        if (result.rowCount === 0) {

            return res.status(404).json({
                error: "Active table not found"
            });

        }

        notifyTableUpdate(req, result.rows[0]);

        res.json({
            message: "Table deactivated successfully"
        });

    } catch (error) {

        handleError(res, error, "Tables DELETE");

    }
});

// =====================================
// EXPORT ROUTER
// =====================================

module.exports = router;
