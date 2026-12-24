import express from 'express';
import db from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';

const router = express.Router();

router.get('/traces/:trace_id', authAdmin, async (req, res) => {
    const [trace] = await db.query(
        'SELECT * FROM normalization_traces WHERE trace_id::text = $1',
        [req.params.trace_id]
    );
    if (!trace) return res.status(404).json({ error: 'Trace tidak ditemukan' });
    res.json(trace);
});

export default router;
