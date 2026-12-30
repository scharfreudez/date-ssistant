#!/usr/bin/env bash
# Jalankan semua simulasi DATE-ssistant di DB lokal baru. Hasil: satu baris per simulasi + RINGKASAN.
# Butuh: Postgres 16 lokal (user postgres, password pw), deno di PATH (atau DENO=/path/deno).
# Pakai: bash tests/run_all.sh            (semua)
#        bash tests/run_all.sh jadwal bill (sebagian)
set -u
# Nyalakan Postgres lokal bila mati (sandbox Claude)
pg_isready -h localhost -q 2>/dev/null || pg_ctlcluster 16 main start 2>/dev/null || true
cd "$(dirname "$0")/.."
export DATE_BOT_TOKEN=123:TEST SUPABASE_DB_URL=postgres://postgres:pw@localhost:5432/dtest SUPABASE_URL=http://storage.mock SUPABASE_SERVICE_ROLE_KEY=x
DENO=${DENO:-$(command -v deno || echo /home/claude/.npm-global/bin/deno)}
OUT=${OUT_DIR:-/tmp/date-tests}; mkdir -p "$OUT"
LIST=${*:-"jadwal rencana_sheet kas ultah avatar command kasus_pinggir minggu_penuh mingguan dashboard resolusi bill putusan paket1 peran+backup hitung demo"}
gagal=0
run() { # nama, file...
  local n=$1; shift; local f; local bad=0 good=0
  for f in "$@"; do
    timeout 300 "$DENO" run -A "tests/$f" > "$OUT/$f.log" 2>&1 || bad=$((bad+1))
    good=$((good + $(grep -c '✅' "$OUT/$f.log"))); bad=$((bad + $(grep -c '❌' "$OUT/$f.log")))
  done
  printf '%-14s %4d lulus %3d gagal\n' "$n" "$good" "$bad"; [ "$bad" -eq 0 ] || gagal=$((gagal+1))
}
for t in $LIST; do
  bash tests/reset_db_lokal.sh > /dev/null 2>&1 || { echo "reset DB gagal (Postgres jalan?)"; exit 2; }
  case $t in
    peran+backup) run "$t" simulasi_peran.ts simulasi_backup.ts ;;
    hitung) run "$t" uji_hitung_bill.ts ;;
    demo) norm() { grep -v '^\s*$\|^{"notify"\|^Listening\|agent-proxy\|dl\.deno' ; }
          timeout 200 "$DENO" run -A tests/demo_alur_jadwal.ts 2>&1 | norm > "$OUT/demo.txt"
          if diff -q "$OUT/demo.txt" <(norm < tests/demo_alur_jadwal_hasil.txt) > /dev/null; then echo "demo           sama dengan hasil tersimpan"; else echo "demo           BERBEDA (bandingkan $OUT/demo.txt dengan tests/demo_alur_jadwal_hasil.txt)"; gagal=$((gagal+1)); fi ;;
    *) run "$t" "simulasi_$t.ts" ;;
  esac
done
echo "RINGKASAN: $([ $gagal -eq 0 ] && echo 'SEMUA LULUS' || echo "$gagal simulasi bermasalah") — log di $OUT"
[ $gagal -eq 0 ]
