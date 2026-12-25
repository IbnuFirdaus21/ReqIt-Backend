const MAX_TRACKED_KEYS = 5000;

const createRateLimiter = ({ windowMs = 60_000, max = 30, message = 'Terlalu banyak permintaan. Coba lagi sebentar.', keyOf = () => '' } = {}) => {
    const hits = new Map();

    return (req, res, next) => {
        const now = Date.now();
        // Satu sekolah sering memakai satu IP yang sama. keyOf menambah pembeda, misalnya email.
        const key = `${req.ip || req.socket?.remoteAddress || 'unknown'}|${keyOf(req)}`;

        if (hits.size > MAX_TRACKED_KEYS) {
            for (const [oldKey, { resetAt }] of hits) {
                if (now >= resetAt) hits.delete(oldKey);
            }
        }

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
