import multer from 'multer';
import path from 'path';

const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
]);

const ALLOWED_EXTENSIONS = new Set([
    '.jpg',
    '.jpeg',
    '.png',
    '.webp',
    '.gif'
]);

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const fileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
        cb(Object.assign(new Error('Format gambar tidak didukung. Gunakan JPG, PNG, WEBP, atau GIF.'), { status: 400 }));
        return;
    }
    cb(null, true);
};

const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE_BYTES }
});

const createImageName = (file) => {
    const ext = path.extname(file.originalname).toLowerCase();
    return `${file.fieldname}-${Date.now()}-${Math.round(Math.random() * 1E9)}${ext}`;
};

export { upload, createImageName };
