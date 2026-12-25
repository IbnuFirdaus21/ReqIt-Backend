-- Tulisan asli siswa selalu disimpan, jadi admin tetap bisa membacanya
-- walaupun alerginya tidak masuk kategori standar.
alter table public.users
    add column allergy_note text check (char_length(allergy_note) <= 300);

-- Batas satu request per hari dijaga database, jadi klik beruntun tidak lolos.
-- Diisi tanggal WIB saat batas aktif, null saat DISABLE_DAILY_REQUEST_LIMIT=true.
alter table public.requests add column limit_date date;
alter table public.requests add constraint requests_user_id_limit_date_key unique (user_id, limit_date);
