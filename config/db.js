import 'dotenv/config';
import pg from 'pg';

// bigint (id) dibaca sebagai number supaya bentuk JSON API tetap sama.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

const DB_ERROR_MESSAGE = 'Server sedang bermasalah. Silakan coba lagi nanti.';

// Vercel menjalankan banyak salinan server sekaligus, jadi harus lewat transaction pooler
// (port 6543). Session pooler (5432) cepat penuh. DATABASE_URL-nya cukup satu, sama dengan di laptop.
const isVercel = Boolean(process.env.VERCEL);
const connectionString = isVercel
    ? process.env.DATABASE_URL?.replace('.pooler.supabase.com:5432/', '.pooler.supabase.com:6543/')
    : process.env.DATABASE_URL;
const isLocal = /@(localhost|127\.0\.0\.1)[:/]/.test(connectionString || '');

const pool = new pg.Pool({
    connectionString,
    max: isVercel ? 3 : 10,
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
            throw Object.assign(new Error(DB_ERROR_MESSAGE), { status: 500 });
        }
        try {
            return (await pool.query(text, params)).rows;
        } catch (err) {
            console.error('Database error:', err.message);
            // Detail query tidak dibocorkan ke client.
            throw Object.assign(new Error(DB_ERROR_MESSAGE), {
                status: 500,
                code: err.code,
                constraint: err.constraint
            });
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
