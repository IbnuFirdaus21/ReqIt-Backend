import express from 'express';
import db, { hasUsersAllergyTypeColumn } from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';
import { STANDARD_ALLERGY_CATEGORIES } from '../normalization/constants.js';
import { normalizeAllergy } from '../normalization/pipeline.js';

const router = express.Router();

const STANDARD_ALLERGY_SET = new Set(STANDARD_ALLERGY_CATEGORIES);

function parseAllergies(details) {
    if (!details || typeof details !== 'string') return [];
    return details
        .split(/[,;]/)
        .map(item => item.trim())
        .filter(item => item.length > 0);
}

router.get('/summary', authAdmin, async (req, res) => {
    const supportsAllergyType = await hasUsersAllergyTypeColumn();
    const allergyTypeSelect = supportsAllergyType ? 'u.allergy_type,' : '';

    const query = `
        SELECT 
            u.nis, 
            u.email,
            ${allergyTypeSelect}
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
        const normalizationCache = new Map();
        let totalMedis = 0;
        let totalPreferensi = 0;

        for (const row of results) {
            const type = row.allergy_type === 'preferensi' ? 'preferensi' : 'medis';
            if (type === 'preferensi') {
                totalPreferensi += 1;
            } else {
                totalMedis += 1;
            }

            const allergies = parseAllergies(row.allergies_details);
            for (const rawAllergy of allergies) {
                const upper = rawAllergy.toUpperCase();
                if (STANDARD_ALLERGY_SET.has(upper)) {
                    allergyStats[upper] = (allergyStats[upper] || 0) + 1;
                    continue;
                }

                const cacheKey = rawAllergy.toLowerCase();
                let normalized = normalizationCache.get(cacheKey);
                if (!normalized) {
                    normalized = await normalizeAllergy(cacheKey);
                    normalizationCache.set(cacheKey, normalized);
                }

                if (normalized?.accepted && normalized.normalized) {
                    allergyStats[normalized.normalized] = (allergyStats[normalized.normalized] || 0) + 1;
                }
            }

            allergyUsers.push({
                nis: row.nis,
                full_name: row.full_name || '-',
                class: row.class || '-',
                email: row.email,
                allergy_type: type,
                allergies_details: row.allergies_details
            });
        }

        const allergyStatsArray = Object.keys(allergyStats)
            .map(allergy => ({ allergy, total: allergyStats[allergy] }))
            .sort((a, b) => b.total - a.total);

        res.json({
            totalAllergyStudents,
            totalMedis,
            totalPreferensi,
            allergyStats: allergyStatsArray,
            allergyUsers
        });
    });
});

export default router;
