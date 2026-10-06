-- Tarefa 06b — Integração PO ↔ Benfeitor da Paz
-- (a) identidade/nível/função; (b) projeção bilateral (PO expõe o que é dele; Benfeitor entrega o dele em snapshot);
-- (c) realizado do Benfeitor em snapshot somente leitura, só agregados (LGPD), conciliado com o orçamento do PO.
-- Idempotente. Não apaga dados. Não altera transactions.

-- 1. Escopos de chave: benfeitor ganha 'snapshot:write' (entrada). Demais apps inalterados.
create or replace function public.po_key_scopes_ok(p_app text, p_direction text, p_scopes text[])
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_app in ('pa','wop','benfeitor','portal')
     and p_direction in ('inbound','outbound')
     and p_scopes is not null and cardinality(p_scopes) > 0
     and p_scopes <@ array['budget:read','projection:read','identity:read','identity:link','snapshot:write']
     and case p_direction
           when 'inbound'  then p_scopes <@ array['identity:link'] or (p_app = 'benfeitor' and p_scopes <@ array['identity:link','snapshot:write'])
           else p_scopes <@ array['budget:read','projection:read','identity:read']
         end
$$;

-- 2. Snapshot do Benfeitor (somente agregados por missão/mês; dono do dado = Benfeitor)
create table if not exists public.po_benfeitor_snapshot (
  id             uuid primary key default gen_random_uuid(),
  year           integer not null check (year between 2000 and 2100),
  month          integer not null check (month between 1 and 12),
  mission_ext_id text    not null check (length(btrim(mission_ext_id)) > 0),
  mission_name   text,
  kind           text    not null check (kind in ('comunhao','benfeitoria')),
  previsto       numeric(14,2) not null default 0,
  realizado      numeric(14,2) not null default 0,
  realizado_10   numeric(14,2),
  realizado_5    numeric(14,2),
  lancamentos    integer,
  source         text    not null default 'benfeitor' check (source = 'benfeitor'),
  version        text    not null check (length(btrim(version)) > 0),
  calculated_at  timestamptz not null,
  received_at    timestamptz not null default now(),
  unique (year, month, mission_ext_id, kind)
);
create index if not exists po_benfeitor_snapshot_year_idx on public.po_benfeitor_snapshot (year, mission_ext_id);
alter table public.po_benfeitor_snapshot enable row level security;
revoke all on table public.po_benfeitor_snapshot from public, anon;
grant select on table public.po_benfeitor_snapshot to authenticated;

-- missão do PO ligada à missão externa (po_entity_links, nunca por nome)
create or replace function public.po_benfeitor_mission(p_ext_id text)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select po_id from public.po_entity_links
   where app = 'benfeitor' and entity_type = 'mission' and external_id = p_ext_id limit 1
$$;
revoke all on function public.po_benfeitor_mission(text) from public, anon;
grant execute on function public.po_benfeitor_mission(text) to authenticated;

drop policy if exists po_benfeitor_snapshot_select on public.po_benfeitor_snapshot;
create policy po_benfeitor_snapshot_select on public.po_benfeitor_snapshot for select to authenticated
  using (public.po_is_admin() or public.po_can_mission(public.po_benfeitor_mission(mission_ext_id)));
-- sem policy de escrita: só a RPC po_benfeitor_ingest grava.

-- 3. (a) Identidade/nível/função para o Benfeitor (somente leitura)
create or replace function public.po_benfeitor_identity(p_key text, p_external_user text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
begin
  if not public.po_key_ok(p_key, 'benfeitor', 'outbound', 'identity:read') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  return public.po_identity_core('benfeitor', p_external_user);
end $$;

-- 4. (b) PO -> Benfeitor: só projeção de origem 'po' (anti-laço: snapshot do Benfeitor nunca volta)
create or replace function public.po_benfeitor_projection(
  p_key text, p_scope_type text default null, p_scope_id text default null,
  p_period_start date default null, p_period_end date default null,
  p_calculated_at timestamptz default null, p_version text default null)
returns jsonb language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare v_rows jsonb; v_links jsonb;
begin
  if not public.po_key_ok(p_key, 'benfeitor', 'outbound', 'projection:read') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.period_start, r.scope_type, r.scope_id), '[]'::jsonb) into v_rows
    from public.po_integration_projection r
   where r.source = 'po'
     and (p_scope_type is null or r.scope_type = p_scope_type)
     and (p_scope_id is null or r.scope_id = p_scope_id)
     and (p_period_start is null or r.period_start >= p_period_start)
     and (p_period_end is null or r.period_end <= p_period_end)
     and (p_calculated_at is null or r.calculated_at >= p_calculated_at)
     and (p_version is null or r.version = p_version);
  select coalesce(jsonb_agg(jsonb_build_object('benfeitor_mission_id', l.external_id, 'po_mission_id', l.po_id)), '[]'::jsonb)
    into v_links from public.po_entity_links l where l.app = 'benfeitor' and l.entity_type = 'mission';
  return jsonb_build_object('api_version','2026-10','calculated_at',now(),'source','po','scope_type',p_scope_type,
         'scope_id',p_scope_id,'period_start',p_period_start,'period_end',p_period_end,'version',p_version,
         'mission_links', v_links, 'data', v_rows);
end $$;

-- 5. (b/c) Benfeitor -> PO: ingestão idempotente do snapshot (chave inbound snapshot:write)
create or replace function public.po_benfeitor_ingest(
  p_key text, p_year integer, p_version text, p_calculated_at timestamptz, p_rows jsonb,
  p_origin text default 'benfeitor')
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_row jsonb; v_k text; v_n int := 0; v_skip int := 0; v_c int; v_unlinked int := 0;
  v_allowed text[] := array['mission_id','mission_name','month','kind','previsto','realizado','realizado_10','realizado_5','lancamentos'];
  v_ext text; v_month int; v_kind text;
begin
  if not public.po_key_ok(p_key, 'benfeitor', 'inbound', 'snapshot:write') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_origin is distinct from 'benfeitor' then
    raise exception 'origem inválida (anti-laço)' using errcode = '22023';
  end if;
  if p_year is null or p_year not between 2000 and 2100 or p_version is null or btrim(p_version) = ''
     or p_calculated_at is null then
    raise exception 'ano, versão e data do cálculo são obrigatórios' using errcode = '22023';
  end if;
  if p_calculated_at > now() + interval '1 day' then
    raise exception 'data do cálculo no futuro' using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'rows deve ser lista com até 5000 itens' using errcode = '22023';
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(v_row) <> 'object' then raise exception 'item inválido' using errcode = '22023'; end if;
    for v_k in select jsonb_object_keys(v_row) loop
      if not (v_k = any (v_allowed)) then
        raise exception 'campo não permitido (LGPD: só agregados): %', v_k using errcode = '22023';
      end if;
    end loop;
    v_ext := btrim(coalesce(v_row->>'mission_id', ''));
    v_kind := v_row->>'kind';
    if v_ext = '' or v_kind not in ('comunhao','benfeitoria') or (v_row->>'month') !~ '^[0-9]{1,2}$' then
      raise exception 'item sem mission_id, kind ou month válidos' using errcode = '22023';
    end if;
    v_month := (v_row->>'month')::int;
    if v_month not between 1 and 12 then raise exception 'month fora de 1..12' using errcode = '22023'; end if;
    if public.po_benfeitor_mission(v_ext) is null then v_unlinked := v_unlinked + 1; end if;

    insert into public.po_benfeitor_snapshot
      (year, month, mission_ext_id, mission_name, kind, previsto, realizado, realizado_10, realizado_5,
       lancamentos, version, calculated_at, received_at)
    values (p_year, v_month, v_ext, left(v_row->>'mission_name', 120), v_kind,
            coalesce(public.po_integration_num(v_row->>'previsto'), 0),
            coalesce(public.po_integration_num(v_row->>'realizado'), 0),
            public.po_integration_num(v_row->>'realizado_10'),
            public.po_integration_num(v_row->>'realizado_5'),
            case when (v_row->>'lancamentos') ~ '^[0-9]+$' then (v_row->>'lancamentos')::int end,
            btrim(p_version), p_calculated_at, now())
    on conflict (year, month, mission_ext_id, kind) do update set
      mission_name = excluded.mission_name, previsto = excluded.previsto, realizado = excluded.realizado,
      realizado_10 = excluded.realizado_10, realizado_5 = excluded.realizado_5, lancamentos = excluded.lancamentos,
      version = excluded.version, calculated_at = excluded.calculated_at, received_at = now()
    where excluded.calculated_at >= public.po_benfeitor_snapshot.calculated_at;
    get diagnostics v_c = row_count;
    if v_c > 0 then v_n := v_n + 1; else v_skip := v_skip + 1; end if;
  end loop;

  insert into public.po_audit_log (actor, action, table_name, record_id, details)
  values (null, 'BENFEITOR_SNAPSHOT', 'po_benfeitor_snapshot', p_year::text,
          jsonb_build_object('version', p_version, 'upserted', v_n, 'stale_skipped', v_skip, 'unlinked', v_unlinked));
  return jsonb_build_object('api_version','2026-10','year',p_year,'version',p_version,
                            'upserted',v_n,'stale_skipped',v_skip,'unlinked_rows',v_unlinked);
end $$;

-- 6. (c) Conciliação lado a lado (usuário logado; visão por escopo: mission_coordinator ou acima)
create or replace function public.po_benfeitor_reconcile(p_year integer default null, p_mission uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_year int := coalesce(p_year, extract(year from now())::int);
  v_out jsonb := '[]'::jsonb; v_unl jsonb := '[]'::jsonb;
  m record; v_secs uuid[]; v_po jsonb; v_months jsonb; v_calc timestamptz; v_ver text;
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  for m in
    select mi.id, mi.name, l.external_id from public.missions mi
    join public.po_entity_links l on l.app = 'benfeitor' and l.entity_type = 'mission' and l.po_id = mi.id
    where (p_mission is null or mi.id = p_mission)
      and (public.po_is_admin() or public.po_can_mission(mi.id))
    order by mi.name
  loop
    select coalesce(array_agg(s.id), '{}'::uuid[]) into v_secs from public.sectors s where s.mission_id = m.id;
    v_po := public.po_projection_payload(v_year, v_secs, false, 'mission');
    select max(calculated_at), max(version) into v_calc, v_ver
      from public.po_benfeitor_snapshot where year = v_year and mission_ext_id = m.external_id;
    select jsonb_agg(jsonb_build_object(
        'month', g.mth,
        'po_revenue_planned', coalesce((pm.x->>'revenue_planned')::numeric, 0),
        'po_revenue_actual',  coalesce((pm.x->>'revenue_actual')::numeric, 0),
        'benfeitor_previsto',  b.prev, 'benfeitor_realizado', b.real,
        'comunhao_previsto', b.cprev, 'comunhao_realizado', b.creal,
        'benfeitoria_previsto', b.bprev, 'benfeitoria_realizado', b.breal,
        'diff_previsto',  case when b.has then round(b.prev - coalesce((pm.x->>'revenue_planned')::numeric, 0), 2) end,
        'diff_realizado', case when b.has then round(b.real - coalesce((pm.x->>'revenue_actual')::numeric, 0), 2) end,
        'status', case when not b.has then 'sem_dados_benfeitor'
                       when abs(b.prev - coalesce((pm.x->>'revenue_planned')::numeric, 0)) <= 0.01
                        and abs(b.real - coalesce((pm.x->>'revenue_actual')::numeric, 0)) <= 0.01 then 'conciliado'
                       else 'divergente' end
      ) order by g.mth) into v_months
    from generate_series(1, 12) g(mth)
    left join lateral (select y as x from jsonb_array_elements(v_po->'by_month') y where (y->>'month')::int = g.mth limit 1) pm on true
    left join lateral (
      select count(*) > 0 as has,
             coalesce(sum(s.previsto), 0) as prev, coalesce(sum(s.realizado), 0) as real,
             coalesce(sum(s.previsto)  filter (where s.kind = 'comunhao'), 0) as cprev,
             coalesce(sum(s.realizado) filter (where s.kind = 'comunhao'), 0) as creal,
             coalesce(sum(s.previsto)  filter (where s.kind = 'benfeitoria'), 0) as bprev,
             coalesce(sum(s.realizado) filter (where s.kind = 'benfeitoria'), 0) as breal
        from public.po_benfeitor_snapshot s
       where s.year = v_year and s.month = g.mth and s.mission_ext_id = m.external_id) b on true;
    v_out := v_out || jsonb_build_object('mission_id', m.id, 'mission_name', m.name,
             'benfeitor_mission_id', m.external_id, 'snapshot_calculated_at', v_calc,
             'snapshot_version', v_ver, 'months', coalesce(v_months, '[]'::jsonb));
  end loop;
  if public.po_is_admin() and p_mission is null then
    select coalesce(jsonb_agg(distinct jsonb_build_object('benfeitor_mission_id', s.mission_ext_id, 'name', s.mission_name)), '[]'::jsonb)
      into v_unl from public.po_benfeitor_snapshot s
     where s.year = v_year and public.po_benfeitor_mission(s.mission_ext_id) is null;
  end if;
  return jsonb_build_object('api_version','2026-10','calculated_at',now(),'year',v_year,
         'note','Comparação lado a lado. A receita do PO pode incluir outras fontes além do Benfeitor; divergência não é erro por si.',
         'missions', v_out, 'unlinked_benfeitor_missions', v_unl);
end $$;

-- 7. Permissões
revoke all on function public.po_benfeitor_identity(text,text) from public;
revoke all on function public.po_benfeitor_projection(text,text,text,date,date,timestamptz,text) from public;
revoke all on function public.po_benfeitor_ingest(text,integer,text,timestamptz,jsonb,text) from public;
revoke all on function public.po_benfeitor_reconcile(integer,uuid) from public, anon;
grant execute on function public.po_benfeitor_identity(text,text) to anon, authenticated, service_role;
grant execute on function public.po_benfeitor_projection(text,text,text,date,date,timestamptz,text) to anon, authenticated, service_role;
grant execute on function public.po_benfeitor_ingest(text,integer,text,timestamptz,jsonb,text) to anon, authenticated, service_role;
grant execute on function public.po_benfeitor_reconcile(integer,uuid) to authenticated, service_role;
