#!/usr/bin/env bash
# Exporta as migrations JÁ APLICADAS do banco para supabase/migrations/ (NÃO reaplica nada).
# Uso: SUPABASE_DB_URL='postgresql://...' ./scripts/export-migrations.sh
# A URL de conexão fica só no seu terminal; não cole no chat nem grave em arquivo.
set -euo pipefail
: "${SUPABASE_DB_URL:?defina SUPABASE_DB_URL}"
OUT="supabase/migrations"; mkdir -p "$OUT"
psql "$SUPABASE_DB_URL" -At -F '|' -c "select version, name from supabase_migrations.schema_migrations order by version" |
while IFS='|' read -r v n; do
  f="$OUT/${v}_${n}.sql"
  psql "$SUPABASE_DB_URL" -At -c "select array_to_string(statements, E'\n') from supabase_migrations.schema_migrations where version='${v}'" > "$f"
  echo "ok $f ($(wc -c < "$f") bytes)"
done
# schema.sql alinhado ao schema real (somente leitura do banco):
if command -v supabase >/dev/null 2>&1; then
  supabase db dump --db-url "$SUPABASE_DB_URL" --schema public -f schema.sql && echo "ok schema.sql"
else
  pg_dump "$SUPABASE_DB_URL" --schema-only --schema=public --no-owner --no-privileges -f schema.sql && echo "ok schema.sql"
fi
# Arquivos antigos de nome diferente (sem versão completa) ficam duplicados: confira e apague os repetidos.
