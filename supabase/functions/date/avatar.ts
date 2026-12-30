// Avatar & foto diri. Tiap orang hanya bisa mengubah miliknya; hasilnya terlihat oleh semua anggota aktif.
// Foto Telegram hanya dipakai kalau pemiliknya memilihnya sendiri.
import { db, HttpError, type Member, memberName, must } from "./core.ts";
import { BUCKET, storage } from "./db.ts";

const GEN = /^gen:[0-9](-[0-9]){5}$/, DAY = 86400e3;
export const photoPath = (a: string | null | undefined) => a?.startsWith("photo:") ? a.slice(6) : null;

// Link foto berlaku 24 jam dan dipakai ulang 12 jam, supaya HP tidak mengunduh foto yang sama terus.
const cache = new Map<string, { url: string; until: number }>();
async function signed(path: string): Promise<string | null> {
  const hit = cache.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await storage.from(BUCKET).createSignedUrl(path, 86400);
  if (error || !data) return null; // foto bermasalah tidak boleh menggagalkan beranda: tampil inisial
  cache.set(path, { url: data.signedUrl, until: Date.now() + DAY / 2 });
  return data.signedUrl;
}
const show = async (m: Member) => {
  const p = photoPath(m.avatar);
  const url = p ? await signed(p).catch(() => null) : m.avatar === "tg" ? m.photo_url : null;
  return { gen: m.avatar?.startsWith("gen:") ? m.avatar.slice(4) : null, url };
};
/** Untuk beranda: avatar semua anggota aktif (nama sudah terlihat oleh semua lewat members.list). */
export const peopleAvatars = (members: Member[]) => Promise.all(members.map(async (m) => ({ id: m.id, name: memberName(m), ...await show(m) })));

export const avatarHandlers = {
  // deno-lint-ignore no-explicit-any
  async "profile.avatar"(me: Member, b: any) {
    let next: string | null;
    if (b instanceof FormData) {
      const file = b.get("file");
      if (!(file instanceof File) || !file.size) throw new HttpError(400, "Pilih gambar dulu.");
      if (file.size > 1024 * 1024) throw new HttpError(400, "Ukuran foto maksimal 1 MB.");
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new HttpError(400, "Format gambar harus JPG, PNG, atau WebP.");
      const path = `avatars/${me.id}/${crypto.randomUUID()}.${file.type.split("/")[1].replace("jpeg", "jpg")}`;
      const up = await storage.from(BUCKET).upload(path, file, { contentType: file.type });
      if (up.error) throw new HttpError(500, "Upload gagal. Coba lagi.");
      next = "photo:" + path;
    } else {
      const v = String(b.avatar ?? "");
      if (v && v !== "tg" && !GEN.test(v)) throw new HttpError(400, "Pilihan avatar tidak dikenal.");
      if (v === "tg" && !me.photo_url) throw new HttpError(400, "Foto Telegram-mu tidak tersedia.");
      next = v || null;
    }
    const old = photoPath(me.avatar);
    const { error } = await db.from("members").update({ avatar: next }).eq("id", me.id);
    if (error) {
      const fresh = photoPath(next);
      if (fresh) await storage.from(BUCKET).remove([fresh]).catch(() => {});
      throw new HttpError(500, "Avatar gagal disimpan. Coba lagi.");
    }
    if (old && old !== photoPath(next)) { cache.delete(old); await storage.from(BUCKET).remove([old]).catch(() => {}); }
    return { ok: true, ...await show({ ...me, avatar: next }) };
  },
};
