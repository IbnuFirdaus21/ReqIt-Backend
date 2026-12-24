import 'dotenv/config';
import pg from 'pg';

// bigint (id) dibaca sebagai number supaya bentuk JSON API tetap sama.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const connectionString = process.env.DATABASE_URL;
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString || '');

const pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 10_000,
    // Koneksi ke Supabase dienkripsi. Sertifikatnya memakai CA milik Supabase
    // yang tidak dikenal Node, jadi verifikasi CA dilewati.
    ssl: isLocal ? false : { rejectUnauthorized: false }
});

// Koneksi idle yang diputus server tidak boleh mematikan proses.
pool.on('error', (err) => console.error('Database pool error:', err.message));

const db = {
    async query(text, params) {
        if (!connectionString) {
            throw Object.assign(new Error('Database error'), { status: 500 });
        }
        try {
            return (await pool.query(text, params)).rows;
        } catch (err) {
            console.error('Database error:', err.message);
            // Detail query tidak dibocorkan ke client.
            throw Object.assign(new Error('Database error'), { status: 500, code: err.code });
        }
    }
};

globalThis.__db = db;

const connectDB = async () => {
    if (!connectionString) {
        console.error('DATABASE_URL belum diisi di .env. Lihat .env.example.');
        return;
    }
    try {
        await db.query('select 1');
        console.log('Connected to Supabase Postgres!');
    } catch {
        console.error('Database connection failed. Cek DATABASE_URL di .env.');
    }
};

export { db, connectDB };
export default db;
