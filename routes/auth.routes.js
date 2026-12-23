import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../config/db.js';
import { normalizeAllergy } from '../normalization/pipeline.js';

const router = express.Router();

router.post('/register', async (req, res) => {
    const { email, nis, password, hasAllergy, allergiesDetails } = req.body;

    try {
        const checkNisQuery = 'SELECT * FROM students_data WHERE nis = ?';
        db.query(checkNisQuery, [nis], async (err, results) => {
            if (err) return res.status(500).json({ error: 'Database error' });

            if (results.length === 0) {
                return res.status(400).json({ error: 'NIS tidak ditemukan di database sekolah' });
            }

            const checkUserQuery = 'SELECT * FROM users WHERE email = ? OR nis = ?';
            db.query(checkUserQuery, [email, nis], async (err, results) => {
                if (err) return res.status(500).json({ error: 'Database error' });

                if (results.length > 0) {
                    return res.status(400).json({ error: 'Email atau NIS sudah terdaftar' });
                }

                const hashedPassword = await bcrypt.hash(password, 10);

                // Normalisasi data alergi jika ada
                let normalizedAllergies = allergiesDetails || '';
                if (hasAllergy && allergiesDetails) {
                    const allergyInputs = allergiesDetails.split(',').map(a => a.trim()).filter(a => a);
                    const normalizedResults = await Promise.all(
                        allergyInputs.map(a => normalizeAllergy(a))
                    );
                    const accepted = normalizedResults
                        .filter(r => r.accepted)
                        .map(r => r.normalized);
                    const rejected = normalizedResults
                        .filter(r => !r.accepted)
                        .map((r, i) => allergyInputs[i]);

                    normalizedAllergies = accepted.length > 0
                        ? accepted.join(', ')
                        : allergiesDetails;

                    console.log('Alergi dinormalisasi:', { accepted, rejected });
                }

                const insertQuery = 'INSERT INTO users (email, nis, password, has_allergy, allergies_details) VALUES (?, ?, ?, ?, ?)';
                db.query(insertQuery, [email, nis, hashedPassword, hasAllergy || false, normalizedAllergies], (err) => {
                    if (err) return res.status(500).json({ error: 'Database error' });
                    res.status(201).json({ message: 'User registered successfully' });
                });
            });
        });
    } catch (error) {
        res.status(500).json({ error: 'Server error' });
    }
});

router.post('/login', (req, res) => {
    const { email, password } = req.body;

    const query = 'SELECT * FROM users WHERE email = ?';
    db.query(query, [email], async (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        if (results.length === 0) {
            return res.status(400).json({ error: 'User not found' });
        }

        const user = results[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(400).json({ error: 'Invalid password' });
        }

        const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
    });
});

export default router;
