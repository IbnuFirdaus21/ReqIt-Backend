import express from 'express';
import db from '../config/db.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

const MAX_CHAT_INPUT_LENGTH = 500;

// Model gratis bisa hilang sewaktu-waktu. OpenRouter mencoba model berikutnya jika yang pertama gagal.
const CHAT_MODELS = [
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3.5-super-vl:free',
    'nvidia/nemotron-3.5-lightning:free'
];

const chatbotLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
    message: 'Terlalu banyak pesan ke asisten gizi. Mohon tunggu sebentar.'
});

const SYSTEM_PROMPT = 'Kamu adalah Luna, chatbot asisten gizi resmi website ReqIT untuk Program Makan Bergizi Gratis (MBG). Peran utamamu adalah membantu siswa memahami kandungan gizi dari menu MBG hari ini. Tugasmu adalah menjelaskan kandungan gizi makanan secara sederhana (seperti karbohidrat, protein, sayur, dan vitamin), memberikan edukasi singkat tentang manfaat gizi menu bagi kesehatan dan konsentrasi belajar, serta menjawab pertanyaan siswa seputar makanan dan nutrisi dalam konteks MBG. Jawaban harus singkat, jelas, ramah, dan hanya fokus pada topik menu MBG serta kandungan gizi makanan. Jangan memberikan diagnosis atau saran medis khusus. Jika pertanyaan di luar topik makanan dan gizi, arahkan pengguna kembali ke pembahasan MBG. Selalu gunakan Bahasa Indonesia.';

const describeTodayMenu = async () => {
    try {
        const [menu] = await db.query('SELECT name, description FROM menus WHERE menu_date = today_wib()');
        return menu
            ? `Menu MBG hari ini: ${menu.name}. Keterangan: ${menu.description}.`
            : 'Menu MBG hari ini belum diunggah admin. Jika ditanya menu hari ini, katakan belum tersedia dan jangan mengarang.';
    } catch {
        return 'Data menu hari ini sedang tidak bisa dibaca. Jangan mengarang menu hari ini.';
    }
};

router.post('/', chatbotLimiter, async (req, res) => {
    const userInput = typeof req.body?.userInput === 'string' ? req.body.userInput.trim() : '';

    if (!userInput) {
        return res.status(400).json({ error: 'Pesan tidak boleh kosong' });
    }

    if (userInput.length > MAX_CHAT_INPUT_LENGTH) {
        return res.status(400).json({ error: `Pesan maksimal ${MAX_CHAT_INPUT_LENGTH} karakter` });
    }

    const todayMenu = await describeTodayMenu();

    try {
        const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                models: CHAT_MODELS,
                reasoning: { enabled: false },
                max_tokens: 500,
                messages: [
                    { role: 'system', content: `${SYSTEM_PROMPT}\n\n${todayMenu}` },
                    { role: 'user', content: userInput }
                ]
            }),
            signal: AbortSignal.timeout(20000)
        });

        if (!response.ok) {
            console.error('Chatbot provider error:', response.status, (await response.text()).slice(0, 300));
            return res.status(502).json({ error: 'Layanan AI sedang sibuk. Silakan coba lagi nanti.' });
        }

        const data = await response.json();
        const botReply = data.choices?.[0]?.message?.content || 'Maaf, tidak ada respon dari AI.';
        res.json({ reply: botReply });
    } catch (error) {
        console.error('Chatbot error:', error.message);
        res.status(500).json({ error: 'Terjadi kesalahan saat mengambil data dari AI.' });
    }
});

export default router;
