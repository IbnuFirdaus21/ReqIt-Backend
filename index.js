import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import db, { connectDB } from './config/db.js';
import { frontendOrigins } from './config/frontend.js';
import authRoutes from './routes/auth.routes.js';
import menusRoutes from './routes/menus.routes.js';
import requestsRoutes from './routes/requests.routes.js';
import ratingsRoutes from './routes/ratings.routes.js';
import feedbacksRoutes from './routes/feedbacks.routes.js';
import allergiesRoutes from './routes/allergies.routes.js';
import chatbotRoutes from './routes/chatbot.routes.js';
import adminRoutes from './routes/admin.routes.js';

const app = express();
const PORT = process.env.PORT || 8800;

app.use(cors(frontendOrigins.length ? { origin: frontendOrigins } : undefined));
// Di belakang proxy hosting, IP asli pengunjung hanya terbaca jika ini diaktifkan
if (process.env.VERCEL || process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
}
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
    req.body ??= {};
    next();
});

app.get('/', (req, res) => {
    res.json({ message: 'ReqIt API aktif' });
});

// Foto menu. Nama filenya selalu baru di tiap unggahan, jadi aman di-cache selamanya.
app.get('/uploads/:file', async (req, res) => {
    const [menu] = await db.query(
        'SELECT image_data FROM menus WHERE image = $1 AND image_data IS NOT NULL',
        [`/uploads/${req.params.file}`]
    );
    if (!menu) return res.status(404).json({ error: 'Foto tidak ditemukan.' });

    res.set('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(path.extname(req.params.file)).send(menu.image_data);
});

// Database connection
connectDB();

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/menus', menusRoutes);
app.use('/api/requests', requestsRoutes);
app.use('/api/ratings', ratingsRoutes);
app.use('/api/feedbacks', feedbacksRoutes);
app.use('/api/allergies', allergiesRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Alamat API tidak ditemukan.' });
});

// Global error handler (termasuk error Multer upload)
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Ukuran file maksimal 2 MB.' });
    }
    if (err.name === 'MulterError') {
        return res.status(400).json({ error: 'File gagal diunggah. Coba pilih gambar lain.' });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Format data tidak valid.' });
    }
    // Akunnya sudah dihapus, tapi token lamanya belum kedaluwarsa
    if (err.code === '23503' && err.constraint?.endsWith('_user_id_fkey')) {
        return res.status(401).json({ error: 'Akun tidak ditemukan. Silakan login lagi.' });
    }
    if (err.code === '22021') {
        return res.status(400).json({ error: 'Teks mengandung karakter yang tidak didukung.' });
    }
    if (err.status) {
        return res.status(err.status).json({ error: err.message });
    }

    console.error('Unexpected error:', err);
    res.status(500).json({ error: 'Server sedang bermasalah. Silakan coba lagi nanti.' });
});

app.listen(PORT, () => {
    console.log(`Backend is running on port ${PORT}!`);
});
