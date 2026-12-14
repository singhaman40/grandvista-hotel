
const express = require("express");
const router = express.Router();
const db = require("./db");

// ==========================================
// GET: ALL MENU ITEMS (ADMIN)
// GET /api/menu
// ==========================================

router.get("/", async (req, res) => {
    try {

        const result = await db.query(`
            SELECT
                id,
                name,
                description,
                category,
                price,
                image AS image_url,
                is_available
            FROM menu_items
            ORDER BY id DESC
        `);

        res.json(result.rows);

    } catch (error) {

        console.error("Menu GET Error:", error);

        res.status(500).json({
            error: "Unable to load menu items"
        });
    }
});


// ==========================================
// GET: AVAILABLE MENU ITEMS (CUSTOMER)
// GET /api/menu/available
// ==========================================

router.get("/available", async (req, res) => {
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

        console.error("Available Menu GET Error:", error);

        res.status(500).json({
            error: "Unable to load available menu"
        });
    }
});


// ==========================================
// POST: ADD NEW FOOD ITEM
// POST /api/menu
// ==========================================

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
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !category.trim() ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and positive price are required"
            });
        }

        const result = await db.query(`
            INSERT INTO menu_items
            (
                name,
                description,
                category,
                price,
                image,
                is_available
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING
                id,
                name,
                description,
                category,
                price,
                image AS image_url,
                is_available
        `, [
            name.trim(),
            typeof description === "string" ? description.trim() : "",
            category.trim(),
            Number(price),
            typeof image_url === "string" ? image_url.trim() : "",
            is_available !== false
        ]);

        res.status(201).json({
            message: "Food item added successfully",
            item: result.rows[0]
        });

    } catch (error) {

        console.error("Menu POST Error:", error);

        res.status(500).json({
            error: "Unable to add food item"
        });
    }
});


// ==========================================
// PUT: UPDATE FOOD ITEM
// PUT /api/menu/:id
// ==========================================

router.put("/:id", async (req, res) => {
    try {

        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                error: "Invalid food item ID"
            });
        }

        const {
            name,
            description,
            category,
            price,
            image_url,
            is_available
        } = req.body;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof category !== "string" ||
            !category.trim() ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and positive price are required"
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
            RETURNING
                id,
                name,
                description,
                category,
                price,
                image AS image_url,
                is_available
        `, [
            name.trim(),
            typeof description === "string" ? description.trim() : "",
            category.trim(),
            Number(price),
            typeof image_url === "string" ? image_url.trim() : "",
            is_available !== false,
            id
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

        res.status(500).json({
            error: "Unable to update food item"
        });
    }
});


// ==========================================
// DELETE: SOFT DELETE FOOD ITEM
// DELETE /api/menu/:id
// ==========================================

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
            error: "Unable to delete food item"
        });
    }
});


// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
