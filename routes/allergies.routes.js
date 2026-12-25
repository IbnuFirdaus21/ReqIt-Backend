import express from 'express';
import db from '../config/db.js';
import { authAdmin } from '../middleware/auth.js';

const router = express.Router();

router.get('/summary', authAdmin, async (req, res) => {
    const allergyUsers = await db.query(`
        SELECT
            s.nis,
            s.full_name,
            COALESCE(s.class, '-') AS class,
            u.email,
            MIN(a.type) AS allergy_type,
            STRING_AGG(a.allergy, ', ' ORDER BY a.allergy) AS allergies_details,
            u.allergy_note
        FROM user_allergies a
        JOIN users u ON u.id = a.user_id
        JOIN students s ON s.nis = u.nis
        WHERE u.role = 'user'
        GROUP BY u.id, s.nis
        ORDER BY s.class, s.full_name
    `);
    const allergyStats = await db.query(`
        SELECT a.allergy, COUNT(*) AS total
        FROM user_allergies a
        JOIN users u ON u.id = a.user_id
        WHERE u.role = 'user'
        GROUP BY a.allergy
        ORDER BY total DESC, a.allergy
    `);

    // MIN(type): 'medis' < 'preferensi', jadi satu alergi medis saja sudah dihitung medis.
    const totalMedis = allergyUsers.filter(user => user.allergy_type === 'medis').length;

    res.json({
        totalAllergyStudents: allergyUsers.length,
        totalMedis,
        totalPreferensi: allergyUsers.length - totalMedis,
        allergyStats,
        allergyUsers
    });
});

export default router;
