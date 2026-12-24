-- Schema ReqIt untuk Supabase (Postgres). Jalankan sekali di database kosong.

-- "Hari ini" selalu dihitung menurut WIB, bukan zona waktu server (UTC).
create function public.today_wib() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

-- Daftar siswa resmi dari sekolah. Hanya NIS di sini yang boleh mendaftar.
create table public.students (
    nis        text primary key,
    full_name  text not null,
    class      text
);

-- Akun login. Siswa wajib punya NIS, admin tidak perlu.
create table public.users (
    id            bigint generated always as identity primary key,
    email         text not null unique check (email = lower(email)),
    password_hash text not null,
    role          text not null default 'user' check (role in ('user', 'admin')),
    nis           text unique references public.students (nis) on update cascade,
    created_at    timestamptz not null default now(),
    check (role = 'admin' or nis is not null)
);

-- Satu baris per alergi. Siswa tanpa baris di sini berarti tidak punya alergi.
create table public.user_allergies (
    user_id  bigint not null references public.users (id) on delete cascade,
    allergy  text not null check (allergy in
        ('DAIRY', 'EGGS', 'PEANUT', 'TREENUT', 'SOY', 'GLUTEN', 'FISH', 'SEAFOOD', 'SESAME')),
    type     text not null check (type in ('medis', 'preferensi')),
    primary key (user_id, allergy)
);

-- Menu yang disajikan, tepat satu per hari.
create table public.menus (
    id          bigint generated always as identity primary key,
    menu_date   date not null unique default public.today_wib(),
    name        text not null,
    description text not null,
    image       text,
    created_at  timestamptz not null default now()
);

-- Menu yang diminta siswa (nama sudah dinormalisasi).
create table public.requests (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users (id) on delete cascade,
    menu_name  text not null,
    created_at timestamptz not null default now()
);
create index requests_user_id_created_at_idx on public.requests (user_id, created_at);

-- Satu siswa satu rating per menu. Menilai ulang berarti mengubah rating lama.
create table public.ratings (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users (id) on delete cascade,
    menu_id    bigint not null references public.menus (id) on delete cascade,
    rating     smallint not null check (rating between 1 and 5),
    comment    text not null default '',
    created_at timestamptz not null default now(),
    unique (user_id, menu_id),
    check (rating > 3 or comment <> '')
);
create index ratings_menu_id_idx on public.ratings (menu_id);

create table public.feedbacks (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users (id) on delete cascade,
    message    text not null check (char_length(message) between 1 and 1000),
    created_at timestamptz not null default now()
);
create index feedbacks_user_id_idx on public.feedbacks (user_id);

-- Log pipeline normalisasi 4 tahap, untuk debugging dan evaluasi.
create table public.normalization_traces (
    trace_id            uuid primary key,
    domain              text not null check (domain in ('menu', 'allergy')),
    raw_input           text,
    final_stage_reached smallint,
    final_status        text check (final_status in ('ACCEPTED', 'REJECTED')),
    final_result        text,
    trace_json          jsonb not null,
    created_at          timestamptz not null default now()
);

-- Semua akses lewat backend Express. RLS aktif tanpa policy menutup tabel
-- dari API publik Supabase, jadi anon key tidak bisa membaca data siswa.
alter table public.students             enable row level security;
alter table public.users                enable row level security;
alter table public.user_allergies       enable row level security;
alter table public.menus                enable row level security;
alter table public.requests             enable row level security;
alter table public.ratings              enable row level security;
alter table public.feedbacks            enable row level security;
alter table public.normalization_traces enable row level security;
