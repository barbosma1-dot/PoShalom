-- Tarefa 06d — Catálogo canônico (regional, missão, setor) do PO para os 5 apps.
-- PO é dono dos nomes; os outros apps leem (catalog:read) e vinculam (catalog:link) por id, nunca por nome.
-- Idempotente. Não apaga dados. IDs preservados.

-- 1. Nomes oficiais: sem espaço nas pontas e sem espaço duplo
do $$
declare s record; nn text;
begin
  for s in select id, name from public.sectors where name <> regexp_replace(btrim(name), '\s+', ' ', 'g') loop
    nn := regexp_replace(btrim(s.name), '\s+', ' ', 'g');
    update public.events e set items = (
        select coalesce(jsonb_agg(case when x->>'sector' = s.name then jsonb_set(x, '{sector}', to_jsonb(nn)) else x end), '[]'::jsonb)
          from jsonb_array_elements(e.items) x)
     where jsonb_typeof(e.items) = 'array' and e.items::text like '%' || replace(s.name, '"', '\"') || '%';
  end loop;
  update public.regionals set name = regexp_replace(btrim(name), '\s+', ' ', 'g') where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');
  update public.missions  set name = regexp_replace(btrim(name), '\s+', ' ', 'g') where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');
  update public.sectors   set name = regexp_replace(btrim(name), '\s+', ' ', 'g') where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');
end $$;

-- 2. Vínculos com status (aprovado / sugerido / pendente / rejeitado)
alter table public.po_entity_links alter column po_id drop not null;
alter table public.po_entity_links add column if not exists status text not null default 'approved';
alter table public.po_entity_links add column if not exists external_name text;
alter table public.po_entity_links add column if not exists suggested_po_id uuid;
alter table public.po_entity_links add column if not exists updated_at timestamptz not null default now();
alter table public.po_entity_links add column if not exists reviewed_by uuid;
alter table public.po_entity_links drop constraint if exists po_entity_links_status_check;
alter table public.po_entity_links add constraint po_entity_links_status_check check (status in ('approved','suggested','pending','rejected'));
alter table public.po_entity_links drop constraint if exists po_entity_links_approved_has_po;
alter table public.po_entity_links add constraint po_entity_links_approved_has_po check (status <> 'approved' or po_id is not null);

create or replace function public.po_entity_link_check() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ok boolean; v_id uuid;
begin
  foreach v_id in array array[new.po_id, new.suggested_po_id] loop
    continue when v_id is null;
    v_ok := case new.entity_type
      when 'regional' then exists (select 1 from public.regionals where id = v_id)
      when 'mission'  then exists (select 1 from public.missions  where id = v_id)
      when 'sector'   then exists (select 1 from public.sectors   where id = v_id)
      when 'event'    then exists (select 1 from public.events    where id = v_id)
      else false end;
    if not v_ok then
      raise exception 'Entidade % % não existe no PO', new.entity_type, v_id using errcode = '23503';
    end if;
  end loop;
  return new;
end $$;

update public.po_entity_links l set external_name = coalesce(l.external_name,
  (select s.mission_name from public.po_benfeitor_snapshot s where s.mission_ext_id = l.external_id limit 1))
 where l.app = 'benfeitor' and l.entity_type = 'mission';

-- 3. Escopos catalog:read (saída) e catalog:link (entrada)
create or replace function public.po_key_scopes_ok(p_app text, p_direction text, p_scopes text[])
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_app in ('pa','wop','benfeitor','portal')
     and p_direction in ('inbound','outbound')
     and p_scopes is not null and cardinality(p_scopes) > 0
     and case p_direction
           when 'inbound'  then p_scopes <@ array['identity:link','catalog:link']
                                or (p_app = 'benfeitor' and p_scopes <@ array['identity:link','catalog:link','snapshot:write'])
           else p_scopes <@ array['budget:read','projection:read','identity:read','catalog:read']
         end
$$;

-- 4. Chave de comparação de nomes (sem acento/caixa/prefixo/UF) — só para SUGERIR, nunca para aprovar
create or replace function public.po_catalog_key(p_type text, p_name text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_type = 'mission'
           then regexp_replace(regexp_replace(public.po_norm_name(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g')), '^(missao|regional)\s+', ''), '\s+[a-z]{2}$', '')
           else regexp_replace(public.po_norm_name(regexp_replace(coalesce(p_name,''), '\s+', ' ', 'g')), '^(missao|regional)\s+', '')
         end
$$;

-- 5. Catálogo (somente dados organizacionais; sem valores financeiros nem pessoas)
create or replace function public.po_catalog_core(p_app text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('api_version','2026-10','calculated_at',now(),'app',p_app,
    'regionals', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name,
      'external_id', (select l.external_id from public.po_entity_links l where l.app = p_app and l.entity_type = 'regional' and l.po_id = r.id and l.status = 'approved' limit 1),
      'missions', coalesce((select jsonb_agg(jsonb_build_object(
          'id', m.id, 'name', m.name,
          'external_id', (select l.external_id from public.po_entity_links l where l.app = p_app and l.entity_type = 'mission' and l.po_id = m.id and l.status = 'approved' limit 1),
          'sectors', coalesce((select jsonb_agg(jsonb_build_object(
              'id', s.id, 'name', s.name, 'area', s.area,
              'external_id', (select l.external_id from public.po_entity_links l where l.app = p_app and l.entity_type = 'sector' and l.po_id = s.id and l.status = 'approved' limit 1)
            ) order by s.name) from public.sectors s where s.mission_id = m.id), '[]'::jsonb)
        ) order by m.name) from public.missions m where m.regional_id = r.id), '[]'::jsonb)
    ) order by r.name) from public.regionals r), '[]'::jsonb))
$$;
revoke all on function public.po_catalog_core(text) from public, anon, authenticated;

do $$
declare a text;
begin
  foreach a in array array['pa','wop','benfeitor','portal'] loop
    execute format($f$
      create or replace function public.po_%1$s_catalog(p_key text) returns jsonb
      language plpgsql stable security definer set search_path = public, extensions, pg_temp as $b$
      begin
        if not public.po_key_ok(p_key, %1$L, 'outbound', 'catalog:read') then
          raise exception 'unauthorized' using errcode = '42501';
        end if;
        return public.po_catalog_core(%1$L);
      end $b$;$f$, a);
    execute format('revoke all on function public.po_%s_catalog(text) from public', a);
    execute format('grant execute on function public.po_%s_catalog(text) to anon, authenticated, service_role', a);
  end loop;
end $$;

-- 6. Vínculo de entidade (entrada): idempotente; só aprova sozinho com nome idêntico e único em regional/missão
create or replace function public.po_link_entity(
  p_key text, p_app text, p_entity_type text, p_external_id text, p_external_name text,
  p_po_id uuid default null, p_parent_po_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_row public.po_entity_links; v_exact uuid[]; v_like uuid[]; v_status text; v_po uuid; v_sug uuid;
  v_name text := regexp_replace(btrim(coalesce(p_external_name,'')), '\s+', ' ', 'g');
begin
  if p_app not in ('pa','wop','benfeitor','portal') then raise exception 'app inválido' using errcode = '22023'; end if;
  if not public.po_key_ok(p_key, p_app, 'inbound', 'catalog:link') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_entity_type not in ('regional','mission','sector') or btrim(coalesce(p_external_id,'')) = '' then
    raise exception 'tipo ou id externo inválido' using errcode = '22023';
  end if;

  select * into v_row from public.po_entity_links where app = p_app and entity_type = p_entity_type and external_id = p_external_id;
  if found then
    update public.po_entity_links set external_name = nullif(v_name,''), updated_at = now() where id = v_row.id returning * into v_row;
    return jsonb_build_object('link_id', v_row.id, 'status', v_row.status, 'po_id', v_row.po_id, 'suggested_po_id', v_row.suggested_po_id, 'created', false);
  end if;

  -- candidatos por nome (exato normalizado e por chave)
  select coalesce(array_agg(id), '{}') into v_exact from (
    select id, name from public.regionals where p_entity_type = 'regional'
    union all select id, name from public.missions where p_entity_type = 'mission'
    union all select id, name from public.sectors where p_entity_type = 'sector' and (p_parent_po_id is null or mission_id = p_parent_po_id)) c
   where public.po_norm_name(c.name) = public.po_norm_name(v_name);
  select coalesce(array_agg(id), '{}') into v_like from (
    select id, name from public.regionals where p_entity_type = 'regional'
    union all select id, name from public.missions where p_entity_type = 'mission'
    union all select id, name from public.sectors where p_entity_type = 'sector' and (p_parent_po_id is null or mission_id = p_parent_po_id)) c
   where public.po_catalog_key(p_entity_type, c.name) = public.po_catalog_key(p_entity_type, v_name);

  if p_po_id is not null then
    v_sug := p_po_id;
    if p_entity_type in ('regional','mission') and v_exact = array[p_po_id] then v_status := 'approved'; v_po := p_po_id; v_sug := null;
    else v_status := 'suggested'; end if;
  elsif p_entity_type in ('regional','mission') and cardinality(v_exact) = 1 then
    v_status := 'approved'; v_po := v_exact[1];
  elsif cardinality(v_like) = 1 then
    v_status := 'suggested'; v_sug := v_like[1];
  else
    v_status := 'pending';
  end if;

  insert into public.po_entity_links (app, entity_type, external_id, po_id, status, external_name, suggested_po_id)
  values (p_app, p_entity_type, p_external_id, v_po, v_status, nullif(v_name,''), v_sug)
  returning * into v_row;
  insert into public.po_audit_log (actor, action, table_name, record_id, details)
  values (null, 'LINK_ENTITY', 'po_entity_links', v_row.id::text,
          jsonb_build_object('app', p_app, 'type', p_entity_type, 'status', v_status));
  return jsonb_build_object('link_id', v_row.id, 'status', v_row.status, 'po_id', v_row.po_id, 'suggested_po_id', v_row.suggested_po_id, 'created', true);
end $$;
revoke all on function public.po_link_entity(text,text,text,text,text,uuid,uuid) from public;
grant execute on function public.po_link_entity(text,text,text,text,text,uuid,uuid) to anon, authenticated, service_role;

-- 7. Revisão por admin
create or replace function public.po_review_entity_link(p_link_id uuid, p_action text, p_po_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_row public.po_entity_links; v_po uuid;
begin
  if not public.po_is_admin() then raise exception 'unauthorized' using errcode = '42501'; end if;
  select * into v_row from public.po_entity_links where id = p_link_id;
  if not found then raise exception 'vínculo não encontrado' using errcode = '22023'; end if;
  if p_action = 'approve' then
    v_po := coalesce(p_po_id, v_row.suggested_po_id, v_row.po_id);
    if v_po is null then raise exception 'informe a entidade do PO' using errcode = '22023'; end if;
    update public.po_entity_links set po_id = v_po, suggested_po_id = null, status = 'approved', reviewed_by = auth.uid(), updated_at = now()
     where id = p_link_id returning * into v_row;
  elsif p_action = 'reject' then
    update public.po_entity_links set po_id = null, suggested_po_id = null, status = 'rejected', reviewed_by = auth.uid(), updated_at = now()
     where id = p_link_id returning * into v_row;
  else
    raise exception 'ação inválida' using errcode = '22023';
  end if;
  insert into public.po_audit_log (actor, action, table_name, record_id, details)
  values (auth.uid(), 'REVIEW_ENTITY_LINK', 'po_entity_links', p_link_id::text, jsonb_build_object('action', p_action));
  return jsonb_build_object('link_id', v_row.id, 'status', v_row.status, 'po_id', v_row.po_id);
end $$;
revoke all on function public.po_review_entity_link(uuid,text,uuid) from public, anon;
grant execute on function public.po_review_entity_link(uuid,text,uuid) to authenticated, service_role;

-- 8. Consumidores existentes só usam vínculos aprovados
create or replace function public.po_benfeitor_mission(p_ext_id text) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select po_id from public.po_entity_links
   where app = 'benfeitor' and entity_type = 'mission' and external_id = p_ext_id and status = 'approved' limit 1
$$;
do $$
declare d text;
begin
  d := pg_get_functiondef('public.po_sync_benfeitor_projects(integer)'::regprocedure);
  if position('po_id is not null' in d) = 0 then
    execute replace(d, E'entity_type = ''mission'' loop', E'entity_type = ''mission'' and status = ''approved'' and po_id is not null loop');
  end if;
  d := pg_get_functiondef('public.po_benfeitor_projection(text,text,text,date,date,timestamptz,text)'::regprocedure);
  if position('l.status' in d) = 0 then
    execute replace(d, E'l.entity_type = ''mission'';', E'l.entity_type = ''mission'' and l.status = ''approved'';');
  end if;
  d := pg_get_functiondef('public.po_benfeitor_reconcile(integer,uuid)'::regprocedure);
  if position('l.status' in d) = 0 then
    execute replace(d, E'l.entity_type = ''mission'' and l.po_id = mi.id', E'l.entity_type = ''mission'' and l.status = ''approved'' and l.po_id = mi.id');
  end if;
end $$;
