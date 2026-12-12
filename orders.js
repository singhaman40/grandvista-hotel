
const express = require("express");
const router = express.Router();
const db = require("../db");

router.post("/", async (req, res) => {
    const { table_number, customer_name, items } = req.body;

    if (!table_number || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            error: "Table number and order items are required"
        });
    }

    const client = await db.connect();

    try {
        await client.query("BEGIN");

        const table = await client.query(
            "SELECT id FROM restaurant_tables WHERE table_number = $1",
            [table_number]
        );

        if (table.rows.length === 0) {
            throw new Error("Invalid table number");
        }

        let total = 0;
        const orderItems = [];

        for (const item of items) {
            const quantity = Number(item.quantity);

            if (!Number.isInteger(quantity) || quantity <= 0) {
                throw new Error("Invalid item quantity");
            }

            const menu = await client.query(
                `SELECT id, price FROM menu_items
                 WHERE id = $1 AND is_available = true`,
                [item.menu_item_id]
            );

            if (menu.rows.length === 0) {
                throw new Error("Menu item not available");
            }

            const price = Number(menu.rows[0].price);
            total += price * quantity;

            orderItems.push({
                id: menu.rows[0].id,
                price,
                quantity
            });
        }

        const order = await client.query(
            `INSERT INTO orders
             (table_id, customer_name, total_amount, status)
             VALUES ($1, $2, $3, 'Pending')
             RETURNING *`,
            [table.rows[0].id, customer_name || "Guest", total]
        );

        for (const item of orderItems) {
            await client.query(
                `INSERT INTO order_items
                 (order_id, menu_item_id, quantity, item_price)
                 VALUES ($1, $2, $3, $4)`,
                [order.rows[0].id, item.id, item.quantity, item.price]
            );
        }

        await client.query("COMMIT");

        res.status(201).json({
            message: "Order placed successfully",
            order: order.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");
        res.status(400).json({ error: error.message });

    } finally {
        client.release();
    }
});

module.exports = router;
