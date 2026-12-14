
const express = require("express");
const router = express.Router();
const db = require("./db");

// GET: All available menu items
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
        console.error("Menu GET Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// POST: Add new food item
router.post("/", async (req, res) => {
    try {
        const {
            name,
            description,
            category,
            price,
            image_url,
            is_available
        } = req.body;

        if (
            !name ||
            !category ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and price are required"
            });
        }

        const result = await db.query(`
            INSERT INTO menu_items
            (name, description, category, price, image, is_available)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *
        `, [
            name.trim(),
            description || "",
            category.trim(),
            Number(price),
            image_url || "",
            is_available !== false
        ]);

        res.status(201).json({
            message: "Food item added successfully",
            item: result.rows[0]
        });

    } catch (error) {
        console.error("Menu POST Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// PUT: Update food item
router.put("/:id", async (req, res) => {
    try {
        const {
            name,
            description,
            category,
            price,
            image_url,
            is_available
        } = req.body;

        if (
            !name ||
            !category ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and price are required"
            });
        }

        const result = await db.query(`
            UPDATE menu_items
            SET
                name = $1,
                description = $2,
                category = $3,
                price = $4,
                image = $5,
                is_available = $6
            WHERE id = $7
            RETURNING *
        `, [
            name.trim(),
            description || "",
            category.trim(),
            Number(price),
            image_url || "",
            is_available !== false,
            Number(req.params.id)
        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        res.json({
            message: "Food item updated successfully",
            item: result.rows[0]
        });

    } catch (error) {
        console.error("Menu PUT Error:", error);
        res.status(500).json({ error: error.message });
    }
});

// DELETE: Safely hide food item
router.delete("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                error: "Invalid food item ID"
            });
        }

        const result = await db.query(`
            UPDATE menu_items
            SET is_available = false
            WHERE id = $1
            RETURNING id
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        res.json({
            message: "Food item deleted successfully"
        });

    } catch (error) {
        console.error("Menu DELETE Error:", error);
        res.status(500).json({
            error: error.message
        });
    }
});

module.exports = router;
