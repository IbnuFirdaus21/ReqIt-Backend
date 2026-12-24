import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db.js';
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

const allowedOrigins = process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(',').map(origin => origin.trim()).filter(Boolean)
    : null;

app.use(cors(allowedOrigins ? { origin: allowedOrigins } : undefined));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static('uploads'));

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

// Global error handler (termasuk error Multer upload)
app.use((err, req, res, next) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Ukuran file maksimal 2 MB.' });
    }
    if (err) {
        return res.status(err.status || 400).json({ error: err.message || 'Terjadi kesalahan pada permintaan.' });
    }
    next();
});

app.listen(PORT, () => {
    console.log(`Backend is running on port ${PORT}!`);
});
