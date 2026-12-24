import express from 'express';
import db from '../config/db.js';
import { authAdmin, authUser } from '../middleware/auth.js';

const router = express.Router();

const MAX_FEEDBACK_LENGTH = 1000;

router.get('/', authAdmin, async (req, res) => {
    res.json(await db.query(
        'SELECT f.*, u.email FROM feedbacks f JOIN users u ON f.user_id = u.id ORDER BY f.created_at DESC'
    ));
});

router.post('/', authUser, async (req, res) => {
    const userId = req.user.id;
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (!message) {
        return res.status(400).json({ error: 'Saran tidak boleh kosong' });
    }

    if (message.length > MAX_FEEDBACK_LENGTH) {
        return res.status(400).json({ error: `Saran maksimal ${MAX_FEEDBACK_LENGTH} karakter` });
    }

    await db.query('INSERT INTO feedbacks (user_id, message) VALUES ($1, $2)', [userId, message]);
    res.status(201).json({ message: 'Feedback submitted successfully' });
});

export default router;
