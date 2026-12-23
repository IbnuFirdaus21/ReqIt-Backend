import express from 'express';
import db from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';

const router = express.Router();

router.get('/traces/:trace_id', authAdmin, (req, res) => {
    const { trace_id } = req.params;

    const query = 'SELECT * FROM normalization_traces WHERE trace_id = ? LIMIT 1';
    db.query(query, [trace_id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        if (results.length === 0) {
            return res.status(404).json({ error: 'Trace tidak ditemukan' });
        }

        res.json(results[0]);
    });
});

export default router;
