/*
# Tarefa 04 — endurecer a RPC de gravação da projeção PA

1. Segurança
- Remove explicitamente a execução anônima de `po_upsert_pa_projection`.
- Mantém a execução apenas para usuários autenticados.
- A função continua verificando internamente `po_is_admin()`.

2. Compatibilidade
- Não altera dados, tabelas ou políticas existentes.
- A leitura externa continua em `po_pa_projection`, protegida por chave PA e escopo `projection:read`.
*/

revoke execute on function public.po_upsert_pa_projection(text, text, date, date, timestamptz, text, text, jsonb) from anon;
revoke execute on function public.po_upsert_pa_projection(text, text, date, date, timestamptz, text, text, jsonb) from public;
grant execute on function public.po_upsert_pa_projection(text, text, date, date, timestamptz, text, text, jsonb) to authenticated;
