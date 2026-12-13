
const express = require("express");
const router = express.Router();
const db = require("./db");

// Submit customer feedback
router.post("/", async (req, res) => {
    try {
        const {
            order_id,
            customer_name,
            food_rating,
            service_rating,
            overall_rating,
            review
        } = req.body;

        if (
            !order_id ||
            !food_rating ||
            !service_rating ||
            !overall_rating
        ) {
            return res.status(400).json({
                error: "Please provide all required ratings and order ID."
            });
        }

        const result = await db.query(
            `INSERT INTO customer_feedback
            (order_id, customer_name, food_rating,
             service_rating, overall_rating, review)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING *`,
            [
                order_id,
                customer_name || "Guest",
                food_rating,
                service_rating,
                overall_rating,
                review || ""
            ]
        );

        res.status(201).json({
            message: "Feedback submitted successfully!",
            feedback: result.rows[0]
        });

    } catch (error) {
        console.error("Feedback Error:", error.message);
        res.status(500).json({
            error: "Unable to submit feedback."
        });
    }
});

// Get all customer feedback
router.get("/", async (req, res) => {
    try {
        const result = await db.query(
            `SELECT * FROM customer_feedback
             ORDER BY created_at DESC`
        );

        res.json(result.rows);

    } catch (error) {
        console.error("Feedback Fetch Error:", error.message);
        res.status(500).json({
            error: "Unable to fetch feedback."
        });
    }
});

module.exports = router;
