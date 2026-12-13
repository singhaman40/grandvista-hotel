
const express = require("express");
const router = express.Router();
const db = require("./db");

// Get all available menu items
router.get("/", async (req, res) => {
    try {
        const result = await db.query(`
            SELECT
                id,
                name,
                description,
                category,
                price,
                image AS image_url
            FROM menu_items
            WHERE is_available = true
            ORDER BY id
        `);

        res.json(result.rows);

    } catch (error) {
        console.error("Menu API Error:", error.message);

        res.status(500).json({
            error: error.message
        });
    }
});

module.exports = router;
