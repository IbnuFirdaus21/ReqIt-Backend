import express from 'express';
import db from '../config/db.js';
import { authAdmin, authUser } from '../middleware/auth.js';
import { normalizeMenuRequest } from '../normalization/pipeline.js';

const router = express.Router();

const REJECTION_MESSAGES = {
    REJECTED_PROFANITY: 'Input mengandung kata tidak pantas. Mohon gunakan bahasa yang sopan.',
    REJECTED_TOO_SHORT: 'Input terlalu pendek. Mohon tulis nama menu yang lebih lengkap.',
    REJECTED_UNRECOGNIZED: 'Menu tidak dikenali. Mohon tulis nama menu yang tersedia.'
};

function normalizeFoodName(name) {
    if (!name) return 'unknown';

    let normalized = name.toLowerCase().trim();
    normalized = normalized.replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ');

    const mappings = {
        'mi ayam': 'mie ayam',
        'mieayam': 'mie ayam',
        'mie ayam pake bakso': 'mie ayam',
        'mie ayam bakso': 'mie ayam',
        'nasi goreng': 'nasi goreng',
        'nasigoreng': 'nasi goreng',
        'nasi goreng spesial': 'nasi goreng',
        'ayam goreng': 'ayam goreng',
        'ayamgoreng': 'ayam goreng',
        'ayam geprek': 'ayam geprek',
        'ayamgeprek': 'ayam geprek',
        'nasi kuning': 'nasi kuning',
        'nasikuning': 'nasi kuning',
        'udang': 'udang',
        'ayam teriyaki': 'ayam teriyaki',
        'ayamteriyaki': 'ayam teriyaki',
        'nasi karage': 'nasi karage',
        'nasikarage': 'nasi karage'
    };

    return mappings[normalized] || normalized;
}

router.get('/', authAdmin, (req, res) => {
    const query = 'SELECT r.*, u.email FROM requests r JOIN users u ON r.user_id = u.id ORDER BY r.created_at DESC';
    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

router.post('/', authUser, async (req, res) => {
    const userId = req.user.id;
    const menuName = typeof req.body?.menuName === 'string' ? req.body.menuName.trim() : '';

    if (!menuName) {
        return res.status(400).json({ error: 'Nama menu wajib diisi' });
    }

    const normalized = await normalizeMenuRequest(menuName);

    if (!normalized.accepted) {
        return res.status(400).json({
            error: REJECTION_MESSAGES[normalized.reason] || 'Input tidak valid.',
            reason: normalized.reason,
            cleanedInput: normalized.cleanedInput
        });
    }

    // Demo: batasi satu request per user per hari untuk pengujian filtering.
    const enforceOneRequestPerDay = process.env.DISABLE_DAILY_REQUEST_LIMIT !== 'true';
    const saveRequest = () => {
        const query = 'INSERT INTO requests (user_id, menu_name) VALUES (?, ?)';
        db.query(query, [userId, normalized.normalized], (err) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            res.status(201).json({
                message: 'Request berhasil dikirim!',
                original: menuName,
                normalized: normalized.normalized,
                menuId: normalized.menuId,
                confidence: normalized.confidence,
                stage: normalized.stage
            });
        });
    };

    if (enforceOneRequestPerDay) {
        const checkQuery = 'SELECT id FROM requests WHERE user_id = ? AND DATE(created_at) = CURDATE()';
        db.query(checkQuery, [userId], (err, results) => {
            if (err) return res.status(500).json({ error: 'Database error' });

            if (results.length > 0) {
                return res.status(400).json({
                    error: 'Anda sudah mengirim request hari ini. Coba lagi besok.'
                });
            }

            saveRequest();
        });
    } else {
        saveRequest();
    }
});

router.get('/summary', authAdmin, (req, res) => {
    const query = 'SELECT menu_name, COUNT(*) as total FROM requests GROUP BY menu_name ORDER BY total DESC';
    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        const mergedData = {};
        results.forEach(row => {
            const food = normalizeFoodName(row.menu_name);
            mergedData[food] = (mergedData[food] || 0) + row.total;
        });

        const finalData = Object.keys(mergedData)
            .map(food => ({ food, total: mergedData[food] }))
            .sort((a, b) => b.total - a.total);

        res.json(finalData);
    });
});

export default router;
