set -e
# DB uji baru (dtest) dari migrasi repo. Butuh Postgres 16 lokal (password pw).
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PGPASSWORD=pw
psql -h localhost -U postgres -qc 'drop database if exists dtest' -c 'create database dtest'
psql -h localhost -U postgres -d dtest -q -v ON_ERROR_STOP=1 -f "$ROOT/tests/stub_supabase.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do psql -h localhost -U postgres -d dtest -q -v ON_ERROR_STOP=1 -f $f; done
psql -h localhost -U postgres -d dtest -qc "insert into vault.secrets values ('date_cron_secret','testcron'),('date_webhook_secret','testhook'),('date_project_url','http://proj.mock'),('date_backup_secret','testbackup'),('date_dashboard_secret','testdash'); insert into date.settings values ('webapp_url','https://app.mock/') on conflict (key) do update set value=excluded.value"
echo db ready
