import express from 'express';
import db from '../config/db.js';
import { authAdmin, authUser } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authAdmin, (req, res) => {
    const query = `
        SELECT r.*, u.email, m.Food AS menu_name
        FROM ratings r
        JOIN users u ON r.user_id = u.id
        LEFT JOIN menus m ON r.menu_id = m.id
        ORDER BY r.created_at DESC
    `;

    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

router.post('/', authUser, (req, res) => {
    const userId = req.user.id;
    const { menuId, rating, comment } = req.body;

    if (rating === undefined || rating === null) {
        return res.status(400).json({ error: 'Rating wajib diisi' });
    }

    const numericRating = parseInt(rating, 10);
    if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
        return res.status(400).json({ error: 'Rating harus antara 1 sampai 5 bintang' });
    }

    const parsedMenuId = menuId !== undefined && menuId !== null && menuId !== ''
        ? parseInt(menuId, 10)
        : null;
    if (parsedMenuId !== null && Number.isNaN(parsedMenuId)) {
        return res.status(400).json({ error: 'Menu ID tidak valid' });
    }

    const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
    if (numericRating <= 3 && !trimmedComment) {
        return res.status(400).json({
            error: 'Untuk rating 3 ke bawah, mohon tuliskan alasan pada kolom umpan balik'
        });
    }

    const insertQuery = 'INSERT INTO ratings (user_id, menu_id, rating, comment) VALUES (?, ?, ?, ?)';
    db.query(insertQuery, [userId, parsedMenuId, numericRating, trimmedComment], (err) => {
        if (err) {
            console.error('Insert rating error:', err);
            return res.status(500).json({ error: 'Database error' });
        }
        res.status(201).json({ message: 'Rating submitted successfully' });
    });
});

export default router;
