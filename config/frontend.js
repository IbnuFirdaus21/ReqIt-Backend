// FRONTEND_URL boleh lebih dari satu, dipisah koma. Yang pertama dipakai untuk link di email.
const frontendOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map(url => url.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const frontendUrl = frontendOrigins[0] ?? (process.env.VERCEL ? null : 'http://localhost:3000');

export { frontendOrigins, frontendUrl };
