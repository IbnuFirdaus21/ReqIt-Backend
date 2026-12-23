import express from 'express';
import db from '../config/db.js';

const router = express.Router();

router.get('/', (req, res) => {
    const query = 'SELECT f.*, u.email FROM feedbacks f JOIN users u ON f.user_id = u.id ORDER BY f.created_at DESC';
    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

router.post('/', (req, res) => {
    const { userId, message } = req.body;
    const query = 'INSERT INTO feedbacks (user_id, message) VALUES (?, ?)';
    db.query(query, [userId, message], (err) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.status(201).json({ message: 'Feedback submitted successfully' });
    });
});

export default router;
