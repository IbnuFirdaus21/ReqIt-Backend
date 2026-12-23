import express from 'express';
import db from '../config/db.js';
import { normalizeAllergy } from '../normalization/pipeline.js';

const router = express.Router();

function parseAllergies(details) {
    if (!details) return [];
    return details.split(/[,;]/).map(item => item.trim().toLowerCase()).filter(item => item.length > 0);
}

router.get('/summary', async (req, res) => {
    const query = `
        SELECT 
            u.nis, 
            u.email,
            u.allergies_details,
            s.full_name,
            s.class
        FROM users u
        LEFT JOIN students_data s ON u.nis = s.nis
        WHERE u.has_allergy = 1 AND u.role = 'user'
    `;

    db.query(query, async (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });

        const totalAllergyStudents = results.length;
        const allergyStats = {};
        const allergyUsers = [];

        for (const row of results) {
            const allergies = parseAllergies(row.allergies_details);
            for (const allergy of allergies) {
                const normalized = await normalizeAllergy(allergy);
                if (normalized && normalized.accepted && normalized.normalized) {
                    allergyStats[normalized.normalized] = (allergyStats[normalized.normalized] || 0) + 1;
                }
            }

            allergyUsers.push({
                nis: row.nis,
                full_name: row.full_name || '-',
                class: row.class || '-',
                email: row.email,
                allergies_details: row.allergies_details
            });
        }

        const allergyStatsArray = Object.keys(allergyStats)
            .map(allergy => ({ allergy, total: allergyStats[allergy] }))
            .sort((a, b) => b.total - a.total);

        res.json({
            totalAllergyStudents,
            allergyStats: allergyStatsArray,
            allergyUsers
        });
    });
});

export default router;
