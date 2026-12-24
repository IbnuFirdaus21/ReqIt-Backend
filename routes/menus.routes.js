import express from 'express';
import db from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.get('/', (req, res) => {
    const query = 'SELECT id, Food AS name, description, image, created_at FROM menus ORDER BY created_at DESC';
    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results);
    });
});

router.get('/today', (req, res) => {
    const query = 'SELECT id, Food AS name, description, image, created_at FROM menus WHERE DATE(created_at) = CURDATE() ORDER BY created_at DESC LIMIT 1';
    db.query(query, (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        res.json(results.length > 0 ? results[0] : null);
    });
});

router.post('/', authAdmin, upload.single('image'), (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const image = req.file ? `/uploads/${req.file.filename}` : null;

    if (!name || !description) {
        return res.status(400).json({ error: 'Name and description are required' });
    }

    const checkQuery = 'SELECT id FROM menus WHERE DATE(created_at) = CURDATE()';
    db.query(checkQuery, (err, results) => {
        if (err) {
            console.error('Check query error:', err);
            return res.status(500).json({ error: 'Database error' });
        }

        if (results.length > 0) {
            // Pertahankan gambar lama jika admin tidak mengunggah gambar baru
            const updateQuery = image
                ? 'UPDATE menus SET Food = ?, description = ?, image = ? WHERE DATE(created_at) = CURDATE()'
                : 'UPDATE menus SET Food = ?, description = ? WHERE DATE(created_at) = CURDATE()';
            const params = image ? [name, description, image] : [name, description];

            db.query(updateQuery, params, (err) => {
                if (err) {
                    console.error('Update query error:', err);
                    return res.status(500).json({ error: 'Database error' });
                }
                res.status(200).json({ message: 'Menu updated successfully' });
            });
        } else {
            const insertQuery = 'INSERT INTO menus (Food, description, image) VALUES (?, ?, ?)';
            db.query(insertQuery, [name, description, image], (err) => {
                if (err) {
                    console.error('Insert query error:', err);
                    return res.status(500).json({ error: 'Database error' });
                }
                res.status(201).json({ message: 'Menu added successfully' });
            });
        }
    });
});

export default router;
