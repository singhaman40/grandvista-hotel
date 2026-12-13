
const { Pool } = require("pg");
const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || undefined,

    host: process.env.DATABASE_URL ? undefined : process.env.DB_HOST,
    port: process.env.DATABASE_URL ? undefined : process.env.DB_PORT,
    database: process.env.DATABASE_URL ? undefined : process.env.DB_NAME,
    user: process.env.DATABASE_URL ? undefined : process.env.DB_USER,
    password: process.env.DATABASE_URL ? undefined : process.env.DB_PASSWORD,

    ssl: process.env.DATABASE_URL
        ? { rejectUnauthorized: false }
        : undefined
});

module.exports = pool;
