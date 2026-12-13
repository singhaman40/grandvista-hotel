
const express = require("express");
const router = express.Router();
const db = require("./db");

router.post("/", async (req, res) => {
    const { table_number, customer_name, items } = req.body;

    if (!table_number || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            error: "Table number and order items are required"
        });
    }

    let client;

    try {
        client = await db.connect();

        await client.query("BEGIN");

        // Validate restaurant table
        const cleanTableNumber = String(table_number).trim();

        const table = await client.query(
            `SELECT id
             FROM restaurant_tables
             WHERE UPPER(TRIM(table_number)) = UPPER($1)
             AND is_active = TRUE`,
            [cleanTableNumber]
        );

        if (table.rows.length === 0) {
            throw new Error("Invalid table number: " + cleanTableNumber);
        }

        let total = 0;
        const orderItems = [];

        // Validate menu items
        for (const item of items) {
            const quantity = Number(item.quantity);
            const menuItemId = Number(item.menu_item_id);

            if (
                !Number.isInteger(quantity) ||
                quantity <= 0 ||
                !Number.isInteger(menuItemId)
            ) {
                throw new Error("Invalid item or quantity");
            }

            const menu = await client.query(
                `SELECT id, price
                 FROM menu_items
                 WHERE id = $1 AND is_available = TRUE`,
                [menuItemId]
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

        // Create order
        const order = await client.query(
            `INSERT INTO orders
             (table_id, total, status)
             VALUES ($1, $2, 'Received')
             RETURNING *`,
            [table.rows[0].id, total]
        );

        // Save order items
        for (const item of orderItems) {
            await client.query(
                `INSERT INTO order_items
                 (order_id, menu_item_id, quantity, price)
                 VALUES ($1, $2, $3, $4)`,
                [
                    order.rows[0].id,
                    item.id,
                    item.quantity,
                    item.price
                ]
            );
        }

        await client.query("COMMIT");

        res.status(201).json({
            message: "Order placed successfully",
            order: order.rows[0]
        });

    } catch (error) {
        if (client) {
            await client.query("ROLLBACK");
        }

        console.error("Order Error:", error);

        res.status(400).json({
            error: error.message
        });

    } finally {
        if (client) {
            client.release();
        }
    }
});

module.exports = router;
