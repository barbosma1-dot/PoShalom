/*
# Tarefa 04 — corrigir a projeção financeira da Integração PA

1. Novas tabelas
- `public.po_integration_projection`: fotografia financeira calculada pelo PO,
  identificada por escopo, período, origem e versão.
- `scope_type` e `scope_id`: escopo da projeção (`all`, `regional`, `mission` ou `sector`).
- `period_start` e `period_end`: período financeiro coberto.
- `calculated_at`: data/hora do cálculo.
- `source`: origem lógica do cálculo.
- `version`: versão idempotente.
- `projection`: conteúdo financeiro calculado em JSONB.
- `created_by` e `updated_at`: rastreabilidade.

2. Segurança
- RLS habilitado na nova tabela.
- Policies separadas para SELECT, INSERT, UPDATE e DELETE.
- Leitura e escrita diretas restritas a administradores do PO.
- A PA lê pela RPC protegida por chave `projection:read`.
- Nenhuma credencial de service role é usada.

3. Funções
- `po_upsert_pa_projection`: sincronização idempotente do PO.
- `po_pa_projection`: leitura PA por escopo, período, data de cálculo e versão.

4. Compatibilidade
- Nenhuma tabela ou coluna existente é removida ou alterada.
- A mudança não mistura a projeção com `transactions`.
*/

create table if not exists public.po_integration_projection (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null,
  scope_id text not null default '',
  period_start date not null,
  period_end date not null,
  calculated_at timestamptz not null default now(),
  source text not null,
  version text not null,
  projection jsonb not null default '{}'::jsonb,
  created_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint po_integration_projection_scope_check check (
    (scope_type = 'all' and scope_id = '') or
    (scope_type in ('regional', 'mission', 'sector') and length(scope_id) > 0)
  ),
  constraint po_integration_projection_period_check check (period_end >= period_start),
  constraint po_integration_projection_source_check check (length(trim(source)) > 0),
  constraint po_integration_projection_version_check check (length(trim(version)) > 0),
  constraint po_integration_projection_unique_version unique (
    scope_type, scope_id, period_start, period_end, source, version
  )
);

create index if not exists idx_po_integration_projection_scope_period
  on public.po_integration_projection (scope_type, scope_id, period_start, period_end);

create index if not exists idx_po_integration_projection_calculated_at
  on public.po_integration_projection (calculated_at desc);

alter table public.po_integration_projection enable row level security;

drop policy if exists "po_integration_projection_select_admin" on public.po_integration_projection;
create policy "po_integration_projection_select_admin"
  on public.po_integration_projection for select to authenticated
  using (public.po_is_admin());

drop policy if exists "po_integration_projection_insert_admin" on public.po_integration_projection;
create policy "po_integration_projection_insert_admin"
  on public.po_integration_projection for insert to authenticated
  with check (public.po_is_admin() and created_by = auth.uid());

drop policy if exists "po_integration_projection_update_admin" on public.po_integration_projection;
create policy "po_integration_projection_update_admin"
  on public.po_integration_projection for update to authenticated
  using (public.po_is_admin())
  with check (public.po_is_admin() and created_by = auth.uid());

drop policy if exists "po_integration_projection_delete_admin" on public.po_integration_projection;
create policy "po_integration_projection_delete_admin"
  on public.po_integration_projection for delete to authenticated
  using (public.po_is_admin());

create or replace function public.po_upsert_pa_projection(
  p_scope_type text, p_scope_id text, p_period_start date, p_period_end date,
  p_calculated_at timestamptz, p_source text, p_version text, p_projection jsonb
)
returns public.po_integration_projection
language plpgsql security definer
set search_path = public, extensions, pg_temp
as $$
declare v_row public.po_integration_projection;
begin
  if not public.po_is_admin() then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  insert into public.po_integration_projection (
    scope_type, scope_id, period_start, period_end, calculated_at,
    source, version, projection, created_by, updated_at
  ) values (
    p_scope_type, coalesce(p_scope_id, ''), p_period_start, p_period_end,
    coalesce(p_calculated_at, now()), p_source, p_version,
    coalesce(p_projection, '{}'::jsonb), auth.uid(), now()
  )
  on conflict (scope_type, scope_id, period_start, period_end, source, version)
  do update set calculated_at = excluded.calculated_at,
                projection = excluded.projection,
                updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.po_upsert_pa_projection(text, text, date, date, timestamptz, text, text, jsonb) from public;
grant execute on function public.po_upsert_pa_projection(text, text, date, date, timestamptz, text, text, jsonb) to authenticated;

create or replace function public.po_pa_projection(
  p_key text, p_scope_type text default null, p_scope_id text default null,
  p_period_start date default null, p_period_end date default null,
  p_calculated_at timestamptz default null, p_version text default null
)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions, pg_temp
as $$
declare v_rows jsonb;
begin
  if p_key is null or length(p_key) < 32 or not exists (
    select 1 from public.po_integration_keys k
    where k.active and k.revoked_at is null and k.app = 'pa'
      and k.scopes @> array['projection:read']::text[]
      and k.key_hash = encode(digest(p_key, 'sha256'), 'hex')
  ) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.period_start, r.scope_type, r.scope_id), '[]'::jsonb)
    into v_rows
  from public.po_integration_projection r
  where (p_scope_type is null or r.scope_type = p_scope_type)
    and (p_scope_id is null or r.scope_id = p_scope_id)
    and (p_period_start is null or r.period_start >= p_period_start)
    and (p_period_end is null or r.period_end <= p_period_end)
    and (p_calculated_at is null or r.calculated_at >= p_calculated_at)
    and (p_version is null or r.version = p_version);

  return jsonb_build_object(
    'api_version', '2026-10', 'calculated_at', now(),
    'scope_type', p_scope_type, 'scope_id', p_scope_id,
    'period_start', p_period_start, 'period_end', p_period_end,
    'version', p_version, 'data', v_rows
  );
end;
$$;

revoke all on function public.po_pa_projection(text, text, text, date, date, timestamptz, text) from public;
grant execute on function public.po_pa_projection(text, text, text, date, date, timestamptz, text) to anon, authenticated;

revoke execute on function public.po_pa_budget(text, integer, text, integer) from anon;
revoke execute on function public.po_pa_identity(text, text) from anon;
