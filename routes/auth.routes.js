import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../config/db.js';
import { getJwtSecret } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { normalizeAllergy } from '../normalization/pipeline.js';

const router = express.Router();

const authLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 15,
    message: 'Terlalu banyak percobaan autentikasi. Silakan coba lagi dalam 1 menit.'
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ALLERGY_TYPES = new Set(['medis', 'preferensi']);

router.post('/register', authLimiter, async (req, res) => {
    const { email, nis, password, hasAllergy, allergyType, allergiesDetails } = req.body;

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanNis = typeof nis === 'string' ? nis.trim() : String(nis || '').trim();

    if (!cleanEmail || !cleanNis || typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Email, NIS, dan password wajib diisi' });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid' });
    }

    if (password.length < 6) {
        return res.status(400).json({ error: 'Password minimal 6 karakter' });
    }

    const isAllergyFlag = Boolean(hasAllergy);
    let resolvedAllergyType = null;
    if (isAllergyFlag) {
        if (!allergyType || !ALLOWED_ALLERGY_TYPES.has(allergyType)) {
            return res.status(400).json({
                error: 'Mohon pilih jenis alergi: reaksi medis atau preferensi (tidak suka)'
            });
        }
        resolvedAllergyType = allergyType;
    }

    const students = await db.query('SELECT nis FROM students WHERE nis = $1', [cleanNis]);
    if (students.length === 0) {
        return res.status(400).json({ error: 'NIS tidak ditemukan di database sekolah' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1 OR nis = $2', [cleanEmail, cleanNis]);
    if (existing.length > 0) {
        return res.status(400).json({ error: 'Email atau NIS sudah terdaftar' });
    }

    let allergies = [];
    if (isAllergyFlag) {
        const allergyInputs = typeof allergiesDetails === 'string'
            ? allergiesDetails.split(/[,;]/).map(a => a.trim()).filter(Boolean)
            : [];

        if (allergyInputs.length === 0) {
            return res.status(400).json({
                error: 'Mohon sebutkan detail alergi atau makanan yang tidak disukai'
            });
        }

        const normalizedResults = await Promise.all(
            allergyInputs.map(a => normalizeAllergy(a))
        );

        const hasProfanity = normalizedResults.some(r => r.reason === 'REJECTED_PROFANITY');
        if (hasProfanity) {
            return res.status(400).json({
                error: 'Input alergi mengandung kata tidak pantas. Mohon gunakan bahasa yang sopan.'
            });
        }

        allergies = [...new Set(
            normalizedResults.filter(r => r.accepted).map(r => r.normalized)
        )];

        if (allergies.length === 0) {
            return res.status(400).json({
                error: 'Alergi tidak dikenali. Contoh yang valid: susu, telur, kacang, ikan, udang, gandum, kedelai, wijen.'
            });
        }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
        // Satu statement: akun dan alerginya tersimpan bersama atau tidak sama sekali.
        await db.query(
            `WITH new_user AS (
                INSERT INTO users (email, nis, password_hash) VALUES ($1, $2, $3) RETURNING id
            )
            INSERT INTO user_allergies (user_id, allergy, type)
            SELECT new_user.id, allergy, $5 FROM new_user, unnest($4::text[]) AS allergy`,
            [cleanEmail, cleanNis, passwordHash, allergies, resolvedAllergyType]
        );
    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Email atau NIS sudah terdaftar' });
        }
        throw err;
    }
    res.status(201).json({ message: 'User registered successfully' });
});

router.post('/login', authLimiter, async (req, res) => {
    const { email, password } = req.body;
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Email dan password wajib diisi' });
    }

    let secret;
    try {
        secret = getJwtSecret();
    } catch {
        return res.status(500).json({ error: 'Konfigurasi autentikasi server belum lengkap' });
    }

    const [user] = await db.query('SELECT * FROM users WHERE email = $1', [cleanEmail]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'Email atau password salah' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: '1h' });
    res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
});

export default router;
