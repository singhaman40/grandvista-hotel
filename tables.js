
const express = require("express");
const router = express.Router();
const db = require("./db");
const QRCode = require("qrcode");
const fs = require("fs");
const path = require("path");

// QR code folder
const qrFolder = path.join(__dirname, "qrcodes");

if (!fs.existsSync(qrFolder)) {
    fs.mkdirSync(qrFolder, { recursive: true });
}

// Public website URL
const BASE_URL = (
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "https://grandvista-hotel-5kxd.onrender.com"
).replace(/\/$/, "");

// Generate QR code for a table
async function generateTableQR(table) {
    const safeName = String(table.table_number).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
    );

    const fileName = `${safeName}.png`;
    const filePath = path.join(qrFolder, fileName);

    const menuURL =
        `${BASE_URL}/menu.html?table=${encodeURIComponent(table.table_number)}`;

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

// GET: View active tables and generate QR codes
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
            const qr_code = await generateTableQR(table);

            tables.push({
                ...table,
                qr_code
            });
        }

        res.json(tables);

    } catch (error) {
        console.error("Tables GET Error:", error.message);
        res.status(500).json({
            error: error.message
        });
    }
});

// POST: Add new restaurant table
router.post("/", async (req, res) => {
    try {
        const { table_number, capacity } = req.body;

        if (
            !table_number ||
            !Number.isInteger(Number(capacity)) ||
            Number(capacity) <= 0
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
            table_number.trim(),
            Number(capacity)
        ]);

        const table = result.rows[0];
        const qr_code = await generateTableQR(table);

        res.status(201).json({
            message: "Restaurant table and QR code created successfully",
            table: {
                ...table,
                qr_code
            }
        });

    } catch (error) {
        console.error("Tables POST Error:", error.message);
        res.status(500).json({
            error: error.message
        });
    }
});

// PUT: Update restaurant table
router.put("/:id", async (req, res) => {
    try {
        const { table_number, capacity } = req.body;

        if (
            !table_number ||
            !Number.isInteger(Number(capacity)) ||
            Number(capacity) <= 0
        ) {
            return res.status(400).json({
                error: "Valid table number and capacity are required"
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
            table_number.trim(),
            Number(capacity),
            Number(req.params.id)
        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Active table not found"
            });
        }

        const table = result.rows[0];
        const qr_code = await generateTableQR(table);

        res.json({
            message: "Restaurant table updated successfully",
            table: {
                ...table,
                qr_code
            }
        });

    } catch (error) {
        console.error("Tables PUT Error:", error.message);
        res.status(500).json({
            error: error.message
        });
    }
});

// DELETE: Safely deactivate table
router.delete("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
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

        const table = result.rows[0];

        res.json({
            message: "Restaurant table deleted successfully"
        });

    } catch (error) {
        console.error("Tables DELETE Error:", error.message);
        res.status(500).json({
            error: error.message
        });
    }
});

module.exports = router;
