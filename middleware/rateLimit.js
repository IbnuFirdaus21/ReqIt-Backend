const createRateLimiter = ({ windowMs = 60_000, max = 30, message = 'Terlalu banyak permintaan. Coba lagi sebentar.' } = {}) => {
    const hits = new Map();

    return (req, res, next) => {
        const now = Date.now();
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        const entry = hits.get(key);

        if (!entry || now >= entry.resetAt) {
            hits.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }

        if (entry.count >= max) {
            const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
            res.set('Retry-After', String(retryAfter));
            return res.status(429).json({ error: message });
        }

        entry.count += 1;
        return next();
    };
};

export { createRateLimiter };
