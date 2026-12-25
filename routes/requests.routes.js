import express from 'express';
import db from '../config/db.js';
import { authAdmin, authUser } from '../middleware/auth.js';
import { normalizeMenuRequest } from '../normalization/pipeline.js';

const router = express.Router();

const REJECTION_MESSAGES = {
    REJECTED_PROFANITY: 'Input mengandung kata tidak pantas. Mohon gunakan bahasa yang sopan.',
    REJECTED_TOO_SHORT: 'Input terlalu pendek. Mohon tulis nama menu yang lebih lengkap.',
    REJECTED_UNRECOGNIZED: 'Menu tidak dikenali. Coba tulis lebih lengkap, misalnya "mie goreng" atau "soto ayam".'
};

const MAX_MENU_NAME_LENGTH = 100;

// Awal periode ringkasan menurut tanggal WIB, null berarti sejak awal
const SUMMARY_START_DATES = {
    today: 'today_wib()',
    week: 'today_wib() - 6',
    month: 'today_wib() - 29',
    all: null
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

router.get('/', authAdmin, async (req, res) => {
    res.json(await db.query(
        'SELECT r.*, u.email FROM requests r JOIN users u ON r.user_id = u.id ORDER BY r.created_at DESC'
    ));
});

router.post('/', authUser, async (req, res) => {
    const userId = req.user.id;
    const menuName = typeof req.body?.menuName === 'string' ? req.body.menuName.trim() : '';

    if (!menuName) {
        return res.status(400).json({ error: 'Nama menu wajib diisi' });
    }

    if (menuName.length > MAX_MENU_NAME_LENGTH) {
        return res.status(400).json({ error: `Nama menu maksimal ${MAX_MENU_NAME_LENGTH} karakter` });
    }

    const normalized = await normalizeMenuRequest(menuName);

    if (normalized.reason === 'API_ERROR') {
        return res.status(503).json({ error: 'Pengecekan menu sedang sibuk. Coba kirim lagi sebentar.' });
    }

    if (!normalized.accepted) {
        return res.status(400).json({
            error: REJECTION_MESSAGES[normalized.reason] || 'Input tidak valid.',
            reason: normalized.reason,
            cleanedInput: normalized.cleanedInput
        });
    }

    // Demo: batasi satu request per user per hari untuk pengujian filtering.
    const enforceOneRequestPerDay = process.env.DISABLE_DAILY_REQUEST_LIMIT !== 'true';
    try {
        await db.query(
            `INSERT INTO requests (user_id, menu_name, limit_date)
             VALUES ($1, $2, CASE WHEN $3::boolean THEN today_wib() END)`,
            [userId, normalized.normalized, enforceOneRequestPerDay]
        );
    } catch (err) {
        if (err.constraint === 'requests_user_id_limit_date_key') {
            return res.status(400).json({
                error: 'Anda sudah mengirim request hari ini. Coba lagi besok.'
            });
        }
        throw err;
    }

    res.status(201).json({
        message: 'Request berhasil dikirim!',
        original: menuName,
        normalized: normalized.normalized,
        menuId: normalized.menuId,
        confidence: normalized.confidence,
        stage: normalized.stage
    });
});

router.get('/summary', authAdmin, async (req, res) => {
    const range = req.query.range ?? 'today';
    if (!Object.hasOwn(SUMMARY_START_DATES, range)) {
        return res.status(400).json({ error: 'Periode tidak valid' });
    }

    const startDate = SUMMARY_START_DATES[range];
    const results = await db.query(`
        SELECT menu_name, COUNT(*) AS total
        FROM requests
        ${startDate ? `WHERE created_at >= (${startDate})::timestamp AT TIME ZONE 'Asia/Jakarta'` : ''}
        GROUP BY menu_name
        ORDER BY total DESC
    `);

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

export default router;
