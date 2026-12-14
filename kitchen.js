
const express = require("express");
const router = express.Router();
const db = require("./db");

// ======================================
// GET ALL RESTAURANT ORDERS
// ======================================

router.get("/orders", async (req, res) => {

    try {

        const result = await db.query(`
            SELECT
                o.id AS order_id,
                o.customer_name,
                o.total,
                o.total_amount,
                o.status,
                o.payment_method,
                o.payment_status,
                o.created_at,
                o.served_at,

                rt.table_number,

                COALESCE(
                    json_agg(
                        json_build_object(
                            'name', m.name,
                            'menu_item_id', m.id,
                            'quantity', oi.quantity,
                            'price', oi.item_price
                        )
                    ) FILTER (WHERE oi.id IS NOT NULL),
                    '[]'
                ) AS items,

                COALESCE(
                    SUM(oi.quantity),
                    0
                ) AS item_count

            FROM orders o

            JOIN restaurant_tables rt
                ON o.table_id = rt.id

            LEFT JOIN order_items oi
                ON o.id = oi.order_id

            LEFT JOIN menu_items m
                ON oi.menu_item_id = m.id

            GROUP BY o.id, rt.table_number

            ORDER BY o.created_at DESC
        `);

        return res.json(result.rows);

    } catch (error) {

        console.error("Kitchen API Error:", error);

        return res.status(500).json({
            error: error.message
        });

    }

});

// ======================================
// UPDATE ORDER STATUS
// ======================================

router.patch("/orders/:id/status", async (req, res) => {

    try {

        const orderId = Number(req.params.id);

        const { status } = req.body;

        const allowedStatuses = [
            "Received",
            "Pending",
            "Preparing",
            "Ready",
            "Served",
            "Cancelled"
        ];

        if (!Number.isInteger(orderId) || orderId <= 0) {

            return res.status(400).json({
                error: "Invalid order ID"
            });

        }

        if (!allowedStatuses.includes(status)) {

            return res.status(400).json({
                error: "Invalid order status"
            });

        }

        const result = await db.query(
            `
            UPDATE orders

            SET
                status = $1,

                served_at = CASE

                    WHEN $1 = 'Served'
                         AND status <> 'Served'
                    THEN CURRENT_TIMESTAMP

                    WHEN $1 <> 'Served'
                    THEN NULL

                    ELSE served_at

                END

            WHERE id = $2

            RETURNING *
            `,
            [status, orderId]
        );

        if (result.rowCount === 0) {

            return res.status(404).json({
                error: "Order not found"
            });

        }

        return res.json({
            message: "Order status updated successfully",
            order: result.rows[0]
        });

    } catch (error) {

        console.error("Status Update Error:", error);

        return res.status(500).json({
            error: error.message
        });

    }

});

// ======================================
// EXPORT ROUTER
// ======================================

module.exports = router;
