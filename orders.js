
const express = require("express");
const router = express.Router();
const db = require("./db");

// ======================================
// PLACE NEW ORDER
// ======================================

router.post("/", async (req, res) => {

    const {
        table_number,
        customer_name,
        items,
        payment_method
    } = req.body;

    if (!table_number || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            error: "Table number and order items are required"
        });
    }

    const paymentMethod = String(payment_method || "Cash").trim();

    if (!["Cash", "UPI"].includes(paymentMethod)) {
        return res.status(400).json({
            error: "Invalid payment method"
        });
    }

    if (customer_name && String(customer_name).trim().length > 100) {
        return res.status(400).json({
            error: "Customer name is too long"
        });
    }

    let client;

    try {

        client = await db.connect();

        await client.query("BEGIN");

        // FIND ACTIVE RESTAURANT TABLE

        const cleanTableNumber = String(table_number).trim();

        const table = await client.query(
            `SELECT id
             FROM restaurant_tables
             WHERE UPPER(TRIM(table_number)) = UPPER($1)
             AND is_active = TRUE`,
            [cleanTableNumber]
        );

        if (table.rows.length === 0) {
            throw new Error("Invalid or inactive table number");
        }

        // CALCULATE ORDER TOTAL

        let total = 0;

        const orderItems = [];

        for (const item of items) {

            const quantity = Number(item.quantity);
            const menuItemId = Number(item.menu_item_id);

            if (
                !Number.isInteger(quantity) ||
                quantity <= 0 ||
                !Number.isInteger(menuItemId) ||
                menuItemId <= 0
            ) {
                throw new Error("Invalid menu item or quantity");
            }

            const menu = await client.query(
                `SELECT id, price
                 FROM menu_items
                 WHERE id = $1
                 AND is_available = TRUE`,
                [menuItemId]
            );

            if (menu.rows.length === 0) {
                throw new Error("Menu item not available: " + menuItemId);
            }

            const price = Number(menu.rows[0].price);

            if (!Number.isFinite(price) || price < 0) {
                throw new Error("Invalid menu item price");
            }

            total += price * quantity;

            orderItems.push({
                id: menu.rows[0].id,
                price,
                quantity
            });
        }

        // CREATE ORDER

        const orderResult = await client.query(
            `INSERT INTO orders
            (
                table_id,
                customer_name,
                total,
                total_amount,
                status,
                payment_method,
                payment_status
            )
            VALUES
            ($1, $2, $3, $3, 'Received', $4, 'Pending')
            RETURNING *`,
            [
                table.rows[0].id,
                String(customer_name || "Guest").trim(),
                total,
                paymentMethod
            ]
        );

        const newOrder = orderResult.rows[0];

        // SAVE ORDER ITEMS

        for (const item of orderItems) {

            await client.query(
                `INSERT INTO order_items
                (
                    order_id,
                    menu_item_id,
                    quantity,
                    price,
                    item_price
                )
                VALUES ($1, $2, $3, $4, $4)`,
                [
                    newOrder.id,
                    item.id,
                    item.quantity,
                    item.price
                ]
            );

        }

        await client.query("COMMIT");

        return res.status(201).json({
            message: "Order placed successfully",
            order: newOrder
        });

    } catch (error) {

        if (client) {
            await client.query("ROLLBACK");
        }

        console.error("Order Error:", error);

        return res.status(400).json({
            error: error.message
        });

    } finally {

        if (client) {
            client.release();
        }

    }

});

// ======================================
// ADMIN: MARK CASH PAYMENT AS PAID
// ======================================

router.patch("/:id/payment", async (req, res) => {

    try {

        const orderId = Number(req.params.id);

        const { payment_status } = req.body;

        if (!Number.isInteger(orderId) || orderId <= 0) {
            return res.status(400).json({
                error: "Invalid order ID"
            });
        }

        if (payment_status !== "Paid") {
            return res.status(400).json({
                error: "Invalid payment status"
            });
        }

        // ONLY ALLOW CASH ORDERS TO BE MARKED
        // PAID THROUGH THIS CASH-RECEIVED ACTION.

        const result = await db.query(
            `UPDATE orders
             SET payment_status = 'Paid'
             WHERE id = $1
             AND LOWER(TRIM(payment_method)) = 'cash'
             AND LOWER(TRIM(payment_status)) <> 'paid'
             RETURNING id, payment_method, payment_status, total_amount`,
            [orderId]
        );

        if (result.rowCount === 0) {

            const existing = await db.query(
                `SELECT id, payment_method, payment_status
                 FROM orders
                 WHERE id = $1`,
                [orderId]
            );

            if (existing.rowCount === 0) {
                return res.status(404).json({
                    error: "Order not found"
                });
            }

            if (String(existing.rows[0].payment_method).toLowerCase() !== "cash") {
                return res.status(400).json({
                    error: "This action is only available for cash orders"
                });
            }

            return res.status(400).json({
                error: "Payment is already marked as PAID"
            });
        }

        return res.json({
            message: "Cash payment received and marked as PAID",
            order: result.rows[0]
        });

    } catch (error) {

        console.error("Payment Update Error:", error);

        return res.status(500).json({
            error: error.message
        });

    }

});

// ======================================
// EXPORT ROUTER
// ======================================

module.exports = router;
