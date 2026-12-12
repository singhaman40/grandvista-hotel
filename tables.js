
const express = require("express");
const router = express.Router();
const db = require("../db");

// GET: View all restaurant tables
router.get("/", async (req, res) => {
    try {
        const result = await db.query(`
            SELECT * FROM restaurant_tables
            ORDER BY id
        `);

        res.json(result.rows);

    } catch (error) {
        console.error("Tables GET Error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// POST: Add new restaurant table
router.post("/", async (req, res) => {
    try {
        const { table_number, capacity } = req.body;

        if (!table_number || !Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
            return res.status(400).json({
                error: "Valid table number and capacity are required"
            });
        }

        const result = await db.query(`
            INSERT INTO restaurant_tables (table_number, capacity)
            VALUES ($1, $2)
            RETURNING *
        `, [table_number.trim(), Number(capacity)]);

        res.status(201).json({
            message: "Restaurant table added successfully",
            table: result.rows[0]
        });

    } catch (error) {
        console.error("Tables POST Error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// PUT: Update restaurant table
router.put("/:id", async (req, res) => {
    try {
        const { table_number, capacity } = req.body;

        if (!table_number || !Number.isInteger(Number(capacity)) || Number(capacity) <= 0) {
            return res.status(400).json({
                error: "Valid table number and capacity are required"
            });
        }

        const result = await db.query(`
            UPDATE restaurant_tables
            SET table_number = $1,
                capacity = $2
            WHERE id = $3
            RETURNING *
        `, [table_number.trim(), Number(capacity), req.params.id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Table not found" });
        }

        res.json({
            message: "Restaurant table updated successfully",
            table: result.rows[0]
        });

    } catch (error) {
        console.error("Tables PUT Error:", error.message);
        res.status(500).json({ error: error.message });
    }
});

// DELETE: Delete restaurant table
router.delete("/:id", async (req, res) => {
    try {
        const result = await db.query(`
            DELETE FROM restaurant_tables
            WHERE id = $1
            RETURNING *
        `, [req.params.id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Table not found" });
        }

        res.json({ message: "Restaurant table deleted successfully" });

    } catch (error) {
        console.error("Tables DELETE Error:", error.message);
        res.status(500).json({
            error: "Cannot delete this table. It may be linked to existing orders."
        });
    }
});

module.exports = router;
