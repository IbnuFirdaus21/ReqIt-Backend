import jwt from 'jsonwebtoken';

const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is not configured');
    }
    return secret;
};

const authUser = (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Token tidak ditemukan. Silakan login terlebih dahulu.' });
    }

    let secret;
    try {
        secret = getJwtSecret();
    } catch {
        return res.status(500).json({ error: 'Konfigurasi autentikasi server belum lengkap' });
    }

    const token = authHeader.split(' ')[1];
    jwt.verify(token, secret, (err, decoded) => {
        if (err) {
            return res.status(401).json({ error: 'Token tidak valid atau sudah kedaluwarsa' });
        }

        req.user = decoded;
        next();
    });
};

const authAdmin = (req, res, next) => {
    authUser(req, res, () => {
        if (req.user?.role !== 'admin') {
            return res.status(403).json({ error: 'Akses admin diperlukan' });
        }
        next();
    });
};

export { authUser, authAdmin, getJwtSecret };
