import jwt from 'jsonwebtoken';

const authAdmin = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token tidak ditemukan' });
    }

    const token = authHeader.split(' ')[1];
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).json({ error: 'Token tidak valid' });
        }

        if (decoded.role !== 'admin') {
            return res.status(403).json({ error: 'Akses admin diperlukan' });
        }

        req.user = decoded;
        next();
    });
};

export { authAdmin };
