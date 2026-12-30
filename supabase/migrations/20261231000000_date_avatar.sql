-- Avatar / foto diri per anggota. Hanya menambah satu kolom; data lama tidak berubah (kosong = inisial).
-- Isi: 'gen:<rambut>-<mata>-<kacamata>-<mulut>-<baju>-<latar>', 'tg' (foto Telegram), atau 'photo:<path di bucket date-proofs>'.
alter table date.members add column avatar text check (avatar is null or avatar = 'tg' or avatar ~ '^gen:[0-9](-[0-9]){5}$' or avatar ~ '^photo:avatars/[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp)$');
