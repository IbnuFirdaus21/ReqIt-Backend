import 'dotenv/config';
import mysql from 'mysql';

const db = mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mbg_db'
});

const connectDB = () => {
    db.connect((err) => {
        if (err) {
            console.error('Database connection failed:', err);
            return;
        }
        globalThis.__db = db;
        console.log('Connected to MySQL database!');
    });
};

export { db, connectDB };
export default db;
