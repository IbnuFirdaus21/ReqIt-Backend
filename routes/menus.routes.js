import express from 'express';
import db from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';
import { upload, createImageName } from '../middleware/upload.js';

const router = express.Router();

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;

router.get('/', async (req, res) => {
    res.json(await db.query(
        'SELECT id, name, description, image, created_at FROM menus ORDER BY menu_date DESC'
    ));
});

router.get('/today', async (req, res) => {
    const [menu] = await db.query(
        'SELECT id, name, description, image, created_at FROM menus WHERE menu_date = today_wib()'
    );
    res.json(menu ?? null);
});

router.post('/', authAdmin, upload.single('image'), async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const image = req.file ? `/uploads/${createImageName(req.file)}` : null;

    if (!name || !description) {
        return res.status(400).json({ error: 'Nama dan deskripsi menu wajib diisi' });
    }
    if (name.length > MAX_NAME_LENGTH) {
        return res.status(400).json({ error: `Nama menu maksimal ${MAX_NAME_LENGTH} karakter` });
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
        return res.status(400).json({ error: `Deskripsi maksimal ${MAX_DESCRIPTION_LENGTH} karakter` });
    }

    // Satu menu per hari: unggahan kedua di hari yang sama mengubah menu tadi.
    // Gambar lama dipertahankan jika admin tidak mengunggah gambar baru.
    const [{ inserted }] = await db.query(
        `INSERT INTO menus (name, description, image, image_data) VALUES ($1, $2, $3, $4)
         ON CONFLICT (menu_date) DO UPDATE SET
            name = excluded.name,
            description = excluded.description,
            image = COALESCE(excluded.image, menus.image),
            image_data = COALESCE(excluded.image_data, menus.image_data)
         RETURNING (xmax = 0) AS inserted`,
        [name, description, image, req.file?.buffer ?? null]
    );

    if (inserted) {
        return res.status(201).json({ message: 'Menu added successfully' });
    }
    res.status(200).json({ message: 'Menu updated successfully' });
});

export default router;
