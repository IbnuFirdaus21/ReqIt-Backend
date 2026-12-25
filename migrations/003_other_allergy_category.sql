-- LAINNYA: alergi di luar 9 kategori standar, misalnya nanas atau durian.
alter table public.user_allergies drop constraint user_allergies_allergy_check;
alter table public.user_allergies add constraint user_allergies_allergy_check check (allergy in
    ('DAIRY', 'EGGS', 'PEANUT', 'TREENUT', 'SOY', 'GLUTEN', 'FISH', 'SEAFOOD', 'SESAME', 'LAINNYA'));
