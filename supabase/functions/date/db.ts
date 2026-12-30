// Akses database DATE: koneksi Postgres langsung (pola sama dengan function `tracker`).
// Skema "date" TIDAK dibuka ke Data API, jadi function DATE adalah satu-satunya jalan masuk.
// Builder kecil di bawah meniru bagian API supabase-js yang dipakai kode ini dan selalu
// mengunci query ke skema "date".
import postgres from "npm:postgres@3.4.5";
import { createClient } from "npm:@supabase/supabase-js@2";

const SCHEMA = "date";

function isoTs(x: string) {
  let s = x.replace(" ", "T");
  if (/[+-]\d\d$/.test(s)) s += ":00";
  return new Date(s).toISOString();
}

export const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  prepare: false,
  max: 3,
  idle_timeout: 20,
  types: {
    // bigint (Rupiah, Telegram ID) -> number; timestamptz -> ISO string; date -> 'YYYY-MM-DD'
    int8: { to: 20, from: [20], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) },
    tstz: { to: 1184, from: [1184, 1114], serialize: (x: unknown) => (x instanceof Date ? x.toISOString() : String(x)), parse: isoTs },
    date: { to: 1082, from: [1082], serialize: (x: unknown) => String(x), parse: (x: string) => x },
  },
});

/** Hanya untuk Storage (bukti transfer). */
export const storage = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
).storage;
export const BUCKET = "date-proofs";

const IDENT = /^[a-z_][a-z0-9_]*$/;
const ident = (s: string) => {
  if (!IDENT.test(s)) throw new Error(`identifier tidak valid: ${s}`);
  return `"${s}"`;
};
const colList = (cols: string) =>
  cols.trim() === "*" ? "*" : cols.split(",").map((c) => ident(c.trim())).join(", ");

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
// deno-lint-ignore no-explicit-any
export type Res = { data: any; error: unknown };

class Query implements PromiseLike<Res> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private cols = "*";
  private returning = false;
  private where: [string, string, unknown][] = [];
  private orders: [string, boolean][] = [];
  private lim?: number;
  private rows: Row[] = [];
  private patch: Row = {};
  private conflict: string[] = [];
  private mode: "many" | "single" | "maybe" = "many";

  constructor(private table: string) {}

  select(cols = "*") {
    this.cols = cols;
    if (this.op !== "select") this.returning = true;
    return this;
  }
  insert(v: Row | Row[]) { this.op = "insert"; this.rows = Array.isArray(v) ? v : [v]; return this; }
  upsert(v: Row | Row[], o: { onConflict: string }) {
    this.op = "upsert"; this.rows = Array.isArray(v) ? v : [v];
    this.conflict = o.onConflict.split(",").map((s) => s.trim());
    return this;
  }
  update(p: Row) { this.op = "update"; this.patch = p; return this; }
  delete() { this.op = "delete"; return this; }
  eq(c: string, v: unknown) { this.where.push([c, "=", v]); return this; }
  neq(c: string, v: unknown) { this.where.push([c, "<>", v]); return this; }
  gte(c: string, v: unknown) { this.where.push([c, ">=", v]); return this; }
  lte(c: string, v: unknown) { this.where.push([c, "<=", v]); return this; }
  in(c: string, v: unknown[]) { this.where.push([c, "in", v]); return this; }
  match(o: Row) { for (const [k, v] of Object.entries(o)) this.eq(k, v); return this; }
  order(c: string, o: { ascending?: boolean } = {}) { this.orders.push([c, o.ascending !== false]); return this; }
  limit(n: number) { this.lim = n; return this; }
  single() { this.mode = "single"; return this; }
  maybeSingle() { this.mode = "maybe"; return this; }

  private build(): [string, unknown[]] {
    const p: unknown[] = [];
    const ph = (v: unknown) => { p.push(v); return `$${p.length}`; };
    const t = `${ident(SCHEMA)}.${ident(this.table)}`;
    const whereSql = () => this.where.length
      ? " where " + this.where.map(([c, op, v]) =>
        op === "in" ? `${ident(c)} = any(${ph(v)})` : v === null ? `${ident(c)} is ${op === "=" ? "" : "not "}null` : `${ident(c)} ${op} ${ph(v)}`).join(" and ")
      : "";
    const ret = this.returning ? ` returning ${colList(this.cols)}` : "";
    switch (this.op) {
      case "select": {
        let q = `select ${colList(this.cols)} from ${t}${whereSql()}`;
        if (this.orders.length) q += " order by " + this.orders.map(([c, a]) => `${ident(c)} ${a ? "asc" : "desc"}`).join(", ");
        if (this.lim) q += ` limit ${Math.floor(this.lim)}`;
        return [q, p];
      }
      case "insert":
      case "upsert": {
        const keys = [...new Set(this.rows.flatMap((r) => Object.keys(r)))];
        const values = this.rows.map((r) => "(" + keys.map((k) => (k in r && r[k] !== undefined ? ph(r[k]) : "default")).join(", ") + ")");
        let q = `insert into ${t} (${keys.map(ident).join(", ")}) values ${values.join(", ")}`;
        if (this.op === "upsert") {
          const upd = keys.filter((k) => !this.conflict.includes(k));
          q += ` on conflict (${this.conflict.map(ident).join(", ")}) do ` +
            (upd.length ? `update set ${upd.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ")}` : "nothing");
        }
        return [q + ret, p];
      }
      case "update": {
        const sets = Object.entries(this.patch).filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${ident(k)} = ${ph(v)}`).join(", ");
        return [`update ${t} set ${sets}${whereSql()}${ret}`, p];
      }
      case "delete":
        return [`delete from ${t}${whereSql()}${ret}`, p];
    }
  }

  async exec(): Promise<Res> {
    try {
      const [q, p] = this.build();
      // deno-lint-ignore no-explicit-any
      const rows = await sql.unsafe(q, p as any[]) as unknown as Row[];
      const list = [...rows];
      const wantsRows = this.op === "select" || this.returning;
      if (!wantsRows) return { data: null, error: null };
      if (this.mode === "single") {
        return list.length === 1 ? { data: list[0], error: null } : { data: null, error: new Error(`expected 1 row, got ${list.length}`) };
      }
      if (this.mode === "maybe") {
        return list.length <= 1 ? { data: list[0] ?? null, error: null } : { data: null, error: new Error("multiple rows") };
      }
      return { data: list, error: null };
    } catch (e) {
      return { data: null, error: e };
    }
  }

  then<A = Res, B = never>(ok?: ((v: Res) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.exec().then(ok, bad);
  }
}

export const db = { from: (table: string) => new Query(table) };

// ---------- konfigurasi: vault (rahasia) + tabel settings (non-rahasia) ----------
export type Config = {
  cronSecret: string; webhookSecret: string; backupSecret: string; dashboardSecret: string; projectUrl: string;
  webappUrl: string; myjpccUrl: string; dlIds: string[];
  /** Acara mingguan: hari (0=Minggu..6=Sabtu), jam "HH:MM", lokasi & link default, tanggal yang diliburkan. */
  weeklyDay: number; weeklyTime: string; onlineTime: string; defaultLocation: string; discordUrl: string; skipDate: string;
  /** Link Google Sheet jadwal (dibagikan "siapa pun dengan link"); kosong = fitur saran jadwal mati. */
  scheduleSheetUrl: string;
};
let cache: { at: number; c: Config } | null = null;

/** Panggil setelah mengubah date.settings agar request berikutnya membaca nilai baru. */
export function invalidateConfig() { cache = null; }

export async function config(): Promise<Config> {
  if (cache && Date.now() - cache.at < 5 * 60e3) return cache.c;
  const [v, s] = await Promise.all([
    sql<{ name: string; decrypted_secret: string }[]>`
      select name, decrypted_secret from vault.decrypted_secrets where name like 'date\\_%'`,
    sql<{ key: string; value: string }[]>`select key, value from date.settings`,
  ]);
  const vault = Object.fromEntries(v.map((r) => [r.name, r.decrypted_secret]));
  const set = Object.fromEntries(s.map((r) => [r.key, r.value]));
  const c: Config = {
    cronSecret: vault.date_cron_secret ?? "",
    webhookSecret: vault.date_webhook_secret ?? "",
    backupSecret: vault.date_backup_secret ?? "",
    dashboardSecret: vault.date_dashboard_secret ?? "",
    projectUrl: vault.date_project_url ?? Deno.env.get("SUPABASE_URL") ?? "",
    webappUrl: set.webapp_url ?? "",
    myjpccUrl: set.myjpcc_url ?? "",
    dlIds: (set.dl_telegram_ids ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    weeklyDay: Number.isInteger(Number(set.weekly_day)) && set.weekly_day !== "" ? Number(set.weekly_day) : 4,
    weeklyTime: /^\d\d:\d\d$/.test(set.weekly_time ?? "") ? set.weekly_time : "19:00",
    onlineTime: /^\d\d:\d\d$/.test(set.online_time ?? "") ? set.online_time : "19:30",
    scheduleSheetUrl: set.schedule_sheet_url ?? "",
    defaultLocation: set.default_location ?? "Brokoli House",
    discordUrl: set.discord_url ?? "",
    skipDate: set.skip_date ?? "",
  };
  cache = { at: Date.now(), c };
  return c;
}
