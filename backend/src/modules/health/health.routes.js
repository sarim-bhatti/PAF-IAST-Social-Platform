const express = require('express');
const { pool } = require('../../config/db');

const router = express.Router();

// GET /api/health  ->  checks that the server and database are both working
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({
      success: true,
      server: 'running',
      database: rows[0].ok === 1 ? 'connected' : 'problem',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;