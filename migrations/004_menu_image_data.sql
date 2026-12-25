-- Foto menu disimpan di database, karena disk di Vercel tidak bisa ditulisi.
-- Kolom image tetap berisi alamatnya (/uploads/<nama file>).
alter table public.menus add column image_data bytea;
