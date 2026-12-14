
const express = require("express");
const router = express.Router();
const db = require("./db");

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function validId(id) {
    return Number.isInteger(Number(id)) && Number(id) > 0;
}

function notifyMenuUpdate(req, item) {
    const io = req.app.get("io");

    if (io) {
        io.emit("menuUpdated", item || {});
    }
}

// ==========================================
// GET ALL MENU ITEMS (ADMIN)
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
        console.error("Menu GET Error:", error.message);

        res.status(500).json({
            error: "Unable to load menu items"
        });
    }
});

// ==========================================
// GET AVAILABLE MENU ITEMS (CUSTOMER)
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
            ORDER BY category, name
        `);

        res.json(result.rows);

    } catch (error) {
        console.error("Available Menu GET Error:", error.message);

        res.status(500).json({
            error: "Unable to load available menu"
        });
    }
});

// ==========================================
// GET SINGLE MENU ITEM
// GET /api/menu/:id
// ==========================================

router.get("/:id", async (req, res) => {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                error: "Invalid food item ID"
            });
        }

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
            WHERE id = $1
        `, [Number(req.params.id)]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        console.error("Single Menu GET Error:", error.message);

        res.status(500).json({
            error: "Unable to load food item"
        });
    }
});

// ==========================================
// ADD NEW FOOD ITEM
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
            price === "" ||
            price === null ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and positive price are required"
            });
        }

        if (
            image_url !== undefined &&
            image_url !== null &&
            typeof image_url !== "string"
        ) {
            return res.status(400).json({
                error: "Image URL must be text"
            });
        }

        const result = await db.query(`
            INSERT INTO menu_items (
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

        const item = result.rows[0];

        notifyMenuUpdate(req, item);

        res.status(201).json({
            message: "Food item added successfully",
            item
        });

    } catch (error) {
        console.error("Menu POST Error:", error.message);

        res.status(500).json({
            error: "Unable to add food item"
        });
    }
});

// ==========================================
// UPDATE FOOD ITEM
// PUT /api/menu/:id
// ==========================================

router.put("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!validId(id)) {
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
            price === "" ||
            price === null ||
            price === undefined ||
            !Number.isFinite(Number(price)) ||
            Number(price) <= 0
        ) {
            return res.status(400).json({
                error: "Valid name, category and positive price are required"
            });
        }

        if (typeof is_available !== "boolean") {
            return res.status(400).json({
                error: "Valid availability status is required"
            });
        }

        if (
            image_url !== undefined &&
            image_url !== null &&
            typeof image_url !== "string"
        ) {
            return res.status(400).json({
                error: "Image URL must be text"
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
            is_available,
            id
        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        const item = result.rows[0];

        notifyMenuUpdate(req, item);

        res.json({
            message: "Food item updated successfully",
            item
        });

    } catch (error) {
        console.error("Menu PUT Error:", error.message);

        res.status(500).json({
            error: "Unable to update food item"
        });
    }
});

// ==========================================
// UPDATE FOOD AVAILABILITY
// PATCH /api/menu/:id/availability
// ==========================================

router.patch("/:id/availability", async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { is_available } = req.body;

        if (!validId(id)) {
            return res.status(400).json({
                error: "Invalid food item ID"
            });
        }

        if (typeof is_available !== "boolean") {
            return res.status(400).json({
                error: "Availability must be true or false"
            });
        }

        const result = await db.query(`
            UPDATE menu_items
            SET is_available = $1
            WHERE id = $2
            RETURNING id, name, is_available
        `, [is_available, id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        notifyMenuUpdate(req, result.rows[0]);

        res.json({
            message: "Food availability updated successfully",
            item: result.rows[0]
        });

    } catch (error) {
        console.error("Availability Error:", error.message);

        res.status(500).json({
            error: "Unable to update availability"
        });
    }
});

// ==========================================
// DELETE FOOD ITEM (SOFT DELETE)
// DELETE /api/menu/:id
// ==========================================

router.delete("/:id", async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!validId(id)) {
            return res.status(400).json({
                error: "Invalid food item ID"
            });
        }

        const result = await db.query(`
            UPDATE menu_items
            SET is_available = false
            WHERE id = $1
            RETURNING id, name, is_available
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: "Food item not found"
            });
        }

        notifyMenuUpdate(req, result.rows[0]);

        res.json({
            message: "Food item deleted successfully",
            item: result.rows[0]
        });

    } catch (error) {
        console.error("Menu DELETE Error:", error.message);

        res.status(500).json({
            error: "Unable to delete food item"
        });
    }
});

// ==========================================
// EXPORT ROUTER
// ==========================================

module.exports = router;
