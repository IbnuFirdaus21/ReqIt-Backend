import express from 'express';
import db from '../config/db.js';
import { authAdmin, authUser } from '../middleware/auth.js';

const router = express.Router();

const MAX_COMMENT_LENGTH = 1000;

router.get('/', authAdmin, async (req, res) => {
    res.json(await db.query(`
        SELECT r.*, u.email, m.name AS menu_name
        FROM ratings r
        JOIN users u ON r.user_id = u.id
        JOIN menus m ON r.menu_id = m.id
        ORDER BY r.created_at DESC
    `));
});

router.post('/', authUser, async (req, res) => {
    const userId = req.user.id;
    const { menuId, rating, comment } = req.body;

    if (rating === undefined || rating === null) {
        return res.status(400).json({ error: 'Rating wajib diisi' });
    }

    const numericRating = parseInt(rating, 10);
    if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
        return res.status(400).json({ error: 'Rating harus antara 1 sampai 5 bintang' });
    }

    const parsedMenuId = Number(menuId);
    if (!Number.isSafeInteger(parsedMenuId) || parsedMenuId < 1) {
        return res.status(400).json({ error: 'Menu ID tidak valid' });
    }

    const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
    if (trimmedComment.length > MAX_COMMENT_LENGTH) {
        return res.status(400).json({ error: `Komentar maksimal ${MAX_COMMENT_LENGTH} karakter` });
    }
    if (numericRating <= 3 && !trimmedComment) {
        return res.status(400).json({
            error: 'Untuk rating 3 ke bawah, mohon tuliskan alasan pada kolom umpan balik'
        });
    }

    try {
        await db.query(
            `INSERT INTO ratings (user_id, menu_id, rating, comment) VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id, menu_id) DO UPDATE SET
                rating = excluded.rating, comment = excluded.comment, created_at = now()`,
            [userId, parsedMenuId, numericRating, trimmedComment]
        );
    } catch (err) {
        if (err.constraint === 'ratings_menu_id_fkey') {
            return res.status(400).json({ error: 'Menu tidak ditemukan' });
        }
        throw err;
    }
    res.status(201).json({ message: 'Rating submitted successfully' });
});

export default router;
