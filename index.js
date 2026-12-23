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

// Middleware
app.use(cors());
app.use(express.json());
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

app.listen(PORT, () => {
    console.log(`Backend is running on port ${PORT}!`);
});
