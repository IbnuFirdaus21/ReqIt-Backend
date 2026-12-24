import 'dotenv/config';
import mysql from 'mysql';

const db = mysql.createPool({
    connectionLimit: 10,
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mbg_db'
});

globalThis.__db = db;

let allergyTypeColumnSupported = null;

const hasUsersAllergyTypeColumn = () => {
    if (allergyTypeColumnSupported !== null) {
        return Promise.resolve(allergyTypeColumnSupported);
    }

    return new Promise((resolve) => {
        db.query("SHOW COLUMNS FROM users LIKE 'allergy_type'", (err, results) => {
            if (err) {
                resolve(false);
                return;
            }
            allergyTypeColumnSupported = Array.isArray(results) && results.length > 0;
            resolve(allergyTypeColumnSupported);
        });
    });
};

const connectDB = () => {
    db.getConnection((err, connection) => {
        if (err) {
            console.error('Database connection failed:', err);
            return;
        }
        connection.release();
        console.log('Connected to MySQL database pool!');
    });
};

export { db, connectDB, hasUsersAllergyTypeColumn };
export default db;
