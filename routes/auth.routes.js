import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../config/db.js';
import { frontendUrl } from '../config/frontend.js';
import { isMailConfigured, sendMail } from '../config/mailer.js';
import { getJwtSecret } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { normalizeAllergy } from '../normalization/pipeline.js';

const router = express.Router();

// Longgar per IP karena satu kelas bisa memakai WiFi yang sama,
// tapi ketat per akun supaya password tidak bisa ditebak-tebak.
const ipLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 200,
    message: 'Terlalu banyak percobaan dari jaringan ini. Silakan coba lagi dalam 1 menit.'
});
const emailKey = (req) => String(req.body.email ?? '').trim().toLowerCase().slice(0, 255);
const accountLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 10,
    message: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 1 menit.',
    keyOf: emailKey
});
const resetLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 3,
    message: 'Link sudah beberapa kali diminta. Cek inbox dan folder spam, atau coba lagi dalam 15 menit.',
    keyOf: emailKey
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ALLERGY_TYPES = new Set(['medis', 'preferensi']);
const MAX_ALLERGY_NOTE_LENGTH = 300;
const MAX_ALLERGY_ITEMS = 15;
const OTHER_ALLERGY = 'LAINNYA';
const RESET_LINK_MINUTES = 30;

const passwordError = (password) => {
    if (password.length < 6) return 'Password minimal 6 karakter';
    if (password.length > 72) return 'Password maksimal 72 karakter';
    return null;
};

// Hash password ikut jadi kunci tanda tangan. Begitu password diganti, hash-nya berubah
// dan link lama otomatis mati, jadi link hanya bisa dipakai sekali tanpa tabel tambahan.
const resetSecret = (user) => `${getJwtSecret()}:reset:${user.password_hash}`;

router.post('/register', ipLimiter, async (req, res) => {
    const { email, nis, password, hasAllergy, allergyType, allergiesDetails } = req.body;

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanNis = typeof nis === 'string' ? nis.trim() : String(nis || '').trim();

    if (!cleanEmail || !cleanNis || typeof password !== 'string' || !password) {
        return res.status(400).json({ error: 'Email, NIS, dan password wajib diisi' });
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid' });
    }

    if (cleanEmail.length > 255) {
        return res.status(400).json({ error: 'Email terlalu panjang' });
    }

    const invalidPassword = passwordError(password);
    if (invalidPassword) {
        return res.status(400).json({ error: invalidPassword });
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
    let allergyNote = null;
    if (isAllergyFlag) {
        allergyNote = typeof allergiesDetails === 'string' ? allergiesDetails.trim().replace(/\s+/g, ' ') : '';
        const allergyInputs = allergyNote.split(/[,;/&+]|\bdan\b/i).map(a => a.trim()).filter(Boolean);

        if (allergyInputs.length === 0) {
            return res.status(400).json({
                error: 'Mohon sebutkan detail alergi atau makanan yang tidak disukai'
            });
        }

        if (allergyNote.length > MAX_ALLERGY_NOTE_LENGTH || allergyInputs.length > MAX_ALLERGY_ITEMS) {
            return res.status(400).json({
                error: `Maksimal ${MAX_ALLERGY_ITEMS} alergi dan ${MAX_ALLERGY_NOTE_LENGTH} karakter`
            });
        }

        const results = await Promise.all(allergyInputs.map(a => normalizeAllergy(a)));

        if (results.some(r => r.reason === 'REJECTED_PROFANITY')) {
            return res.status(400).json({
                error: 'Input alergi mengandung kata tidak pantas. Mohon gunakan bahasa yang sopan.'
            });
        }

        const foods = results.filter(r => !['REJECTED_NO_FOOD', 'REJECTED_TOO_SHORT'].includes(r.reason));
        if (foods.length === 0) {
            return res.status(400).json({
                error: 'Tulis nama makanannya, contoh: susu, telur, nanas. Kalau tidak punya alergi, pilih "Tidak".'
            });
        }

        // Alergi yang tidak masuk kategori standar tetap dicatat, tidak dibuang diam-diam
        allergies = [...new Set(foods.flatMap(r => (r.accepted ? r.categories : [OTHER_ALLERGY])))];
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
        // Satu statement: akun dan alerginya tersimpan bersama atau tidak sama sekali.
        await db.query(
            `WITH new_user AS (
                INSERT INTO users (email, nis, password_hash, allergy_note) VALUES ($1, $2, $3, $6) RETURNING id
            )
            INSERT INTO user_allergies (user_id, allergy, type)
            SELECT new_user.id, allergy, $5 FROM new_user, unnest($4::text[]) AS allergy`,
            [cleanEmail, cleanNis, passwordHash, allergies, resolvedAllergyType, allergyNote]
        );
    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Email atau NIS sudah terdaftar' });
        }
        throw err;
    }
    res.status(201).json({ message: 'Registrasi berhasil', allergies });
});

router.post('/login', ipLimiter, accountLimiter, async (req, res) => {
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

router.post('/forgot-password', ipLimiter, resetLimiter, async (req, res) => {
    const { email } = req.body;
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!EMAIL_REGEX.test(cleanEmail)) {
        return res.status(400).json({ error: 'Format email tidak valid' });
    }

    const isLocal = !process.env.VERCEL && process.env.NODE_ENV !== 'production';
    if (!frontendUrl || (!isMailConfigured() && !isLocal)) {
        console.error('Reset password belum aktif: isi MAIL_USER, MAIL_PASS, dan FRONTEND_URL.');
        return res.status(503).json({ error: 'Reset password lewat email belum aktif. Hubungi admin sekolah.' });
    }

    const [user] = await db.query('SELECT id, email, password_hash FROM users WHERE email = $1', [cleanEmail]);
    if (user) {
        const token = jwt.sign({ id: user.id }, resetSecret(user), { expiresIn: `${RESET_LINK_MINUTES}m` });
        // Token ditaruh setelah #, bagian yang tidak ikut terkirim ke server atau tercatat di log.
        const link = `${frontendUrl}/reset-password#${token}`;

        if (isMailConfigured()) {
            try {
                await sendMail({
                    to: user.email,
                    subject: 'Reset password ReqIt',
                    text: `Halo,\n\nAda permintaan untuk mengganti password akun ReqIt kamu. Buka link ini untuk membuat password baru:\n\n${link}\n\nLink berlaku ${RESET_LINK_MINUTES} menit dan hanya bisa dipakai sekali. Kalau bukan kamu yang meminta, abaikan email ini. Password kamu tidak berubah.\n\nReqIt`
                });
            } catch (err) {
                console.error('Email reset password gagal dikirim:', err.message);
                return res.status(502).json({ error: 'Email gagal dikirim. Silakan coba lagi nanti.' });
            }
        } else {
            console.log(`[Mode lokal] MAIL_USER belum diisi. Link reset untuk ${user.email}:\n${link}`);
        }
    }

    // Jawabannya sama walau emailnya tidak terdaftar, supaya daftar akun tidak bisa ditebak.
    res.json({ message: 'Kalau email itu terdaftar, link untuk membuat password baru sudah dikirim.' });
});

router.post('/reset-password', ipLimiter, async (req, res) => {
    const { token, password } = req.body;

    if (typeof token !== 'string' || typeof password !== 'string' || !token || !password) {
        return res.status(400).json({ error: 'Link dan password baru wajib diisi' });
    }

    const invalidPassword = passwordError(password);
    if (invalidPassword) {
        return res.status(400).json({ error: invalidPassword });
    }

    const id = jwt.decode(token)?.id;
    const [user] = Number.isSafeInteger(id)
        ? await db.query('SELECT id, password_hash FROM users WHERE id = $1', [id])
        : [];

    try {
        jwt.verify(token, resetSecret(user));
    } catch {
        return res.status(400).json({ error: 'Link sudah tidak berlaku. Minta link baru, ya.' });
    }

    // Syarat hash lama memastikan dua permintaan bersamaan tidak sama-sama berhasil.
    const updated = await db.query(
        'UPDATE users SET password_hash = $1 WHERE id = $2 AND password_hash = $3 RETURNING role',
        [await bcrypt.hash(password, 10), user.id, user.password_hash]
    );
    if (updated.length === 0) {
        return res.status(400).json({ error: 'Link sudah tidak berlaku. Minta link baru, ya.' });
    }
    res.json({ message: 'Password berhasil diganti. Silakan login.', role: updated[0].role });
});

export default router;
