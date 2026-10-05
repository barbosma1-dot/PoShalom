-- =====================================================================
-- PO SHALOM — TAREFA 01: Segurança / RLS / autorização
-- Projeto Supabase do PO (oigarjaueqmlupczpdtv). Rode no SQL Editor, de uma vez.
-- Só mexe em objetos do PO: regionals, missions, sectors, events, transactions,
-- profiles, access_codes, integration_keys, po_integration_keys e funções po_*.
-- NÃO toca em users, contacts, ministries, notifications (são de outros apps).
-- Idempotente. Não apaga dados.
--
-- Princípios:
--   * admin vem SEMPRE de profiles.role = 'admin' (nunca de e-mail fixo);
--   * ninguém altera o próprio role/escopo/setores; coordenador só atribui
--     níveis abaixo do seu, dentro do seu escopo;
--   * códigos de acesso só são resgatados pela RPC po_redeem_access_code;
--   * conexões do SQL Editor / service role são tratadas como confiáveis;
--     o que vem do app (papéis anon/authenticated) passa pelas travas.
--
-- Se um dia não existir nenhum admin, promova pelo SQL Editor:
--   update public.profiles set role = 'admin' where email = '<email>';
--
-- Revisão (continuação da Tarefa 01): as referências a integration_keys,
-- po_integration_keys e po_integration_check agora só rodam se esses objetos
-- existirem (antes, a migration falhava inteira num banco sem eles), e o final
-- mantém como admin os dois e-mails que o app tratava como admin.
-- =====================================================================
begin;

-- Pré-checagem: a migration foi escrita para estes tipos de coluna. Se o banco real
-- for diferente, ela para AQUI com uma mensagem clara (nada é alterado).
do $$
declare t_sectors text; t_created text;
begin
  select udt_name into t_sectors from information_schema.columns
   where table_schema='public' and table_name='profiles' and column_name='allowed_sectors';
  if t_sectors is distinct from '_text' then
    raise exception 'profiles.allowed_sectors precisa ser text[] (hoje: %). Rode antes: alter table public.profiles alter column allowed_sectors type text[] using allowed_sectors::text[];', coalesce(t_sectors,'ausente');
  end if;
  select data_type into t_created from information_schema.columns
   where table_schema='public' and table_name='access_codes' and column_name='created_by';
  if t_created is distinct from 'text' then
    raise exception 'access_codes.created_by precisa ser text (hoje: %). Confira como o app grava esse campo antes de converter.', coalesce(t_created,'ausente');
  end if;
end $$;

-- O gatilho de perfis grava profiles.updated_at; garante a coluna (aditivo, não apaga nada).
alter table public.profiles add column if not exists updated_at timestamptz default now();

-- 0) Limpeza: remove TODAS as policies antigas das tabelas do PO ---------
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('regionals','missions','sectors','events','transactions','profiles','access_codes')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table public.regionals    enable row level security;
alter table public.missions     enable row level security;
alter table public.sectors      enable row level security;
alter table public.events       enable row level security;
alter table public.transactions enable row level security;
alter table public.profiles     enable row level security;
alter table public.access_codes enable row level security;
do $$
begin
  if to_regclass('public.integration_keys') is not null then
    execute 'alter table public.integration_keys enable row level security';
  end if;
  if to_regclass('public.po_integration_keys') is not null then
    execute 'alter table public.po_integration_keys enable row level security';
  end if;
end $$;

-- 1) Funções auxiliares (search_path fixo) -------------------------------
create or replace function public.po_rank(p_role text)
returns int language sql immutable set search_path = public, pg_temp as $$
  select case p_role
    when 'admin' then 5
    when 'regional_coordinator' then 4
    when 'mission_coordinator' then 3
    when 'sector_coordinator' then 2
    else 1 end            -- 'user', 'viewer' e qualquer valor desconhecido
$$;

-- Chamada vinda do app (anon/authenticated) e fora da RPC de resgate?
create or replace function public.po_untrusted()
returns boolean language sql stable set search_path = public, pg_temp as $$
  select coalesce(current_setting('role', true), '') in ('anon', 'authenticated')
     and coalesce(current_setting('po.rpc', true), '') <> 'on'
$$;

create or replace function public.po_role()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'user')
$$;
create or replace function public.po_regional()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select regional_id from public.profiles where id = auth.uid()
$$;
create or replace function public.po_mission()
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select mission_id from public.profiles where id = auth.uid()
$$;
create or replace function public.po_sectors()
returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select allowed_sectors from public.profiles where id = auth.uid()), '{}'::text[])
$$;
create or replace function public.po_is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.po_mission_regional(p_mission uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select regional_id from public.missions where id = p_mission
$$;
create or replace function public.po_sector_mission(p_sector uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select mission_id from public.sectors where id = p_sector
$$;
create or replace function public.po_sector_regional(p_sector uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select m.regional_id from public.sectors s join public.missions m on m.id = s.mission_id where s.id = p_sector
$$;
create or replace function public.po_event_sector(p_event uuid)
returns uuid language sql stable security definer set search_path = public, pg_temp as $$
  select sector_id from public.events where id = p_event
$$;

-- Gerencia (cria/edita) a missão: admin, coord. regional da regional, coord. da missão
create or replace function public.po_can_mission(p_mission uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.po_role()
    when 'admin' then true
    when 'regional_coordinator' then p_mission is not null and public.po_mission_regional(p_mission) = public.po_regional()
    when 'mission_coordinator'  then p_mission is not null and p_mission = public.po_mission()
    else false end
$$;

create or replace function public.po_can_see_mission(p_mission uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.po_can_mission(p_mission)
      or (public.po_role() = 'sector_coordinator' and exists (
            select 1 from public.sectors s
            where s.mission_id = p_mission and s.id::text = any (public.po_sectors())))
$$;

create or replace function public.po_can_see_regional(p_regional uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.po_role()
    when 'admin' then true
    when 'regional_coordinator' then p_regional is not null and p_regional = public.po_regional()
    when 'mission_coordinator'  then p_regional is not null and p_regional = public.po_mission_regional(public.po_mission())
    when 'sector_coordinator'   then p_regional is not null and exists (
         select 1 from public.sectors s join public.missions m on m.id = s.mission_id
         where m.regional_id = p_regional and s.id::text = any (public.po_sectors()))
    else false end
$$;

-- Lê/escreve em eventos e lançamentos do setor
create or replace function public.po_can_edit_sector(p_sector uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.po_role()
    when 'admin' then true
    when 'regional_coordinator' then p_sector is not null and public.po_sector_regional(p_sector) = public.po_regional()
    when 'mission_coordinator'  then p_sector is not null and public.po_sector_mission(p_sector) = public.po_mission()
    when 'sector_coordinator'   then p_sector is not null and p_sector::text = any (public.po_sectors())
    else false end
$$;

-- O chamador pode gerenciar um perfil com este nível/escopo?
create or replace function public.po_profile_manageable(p_role text, p_regional uuid, p_mission uuid)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.profiles%rowtype;
begin
  select * into r from public.profiles where id = auth.uid();
  if not found then return false; end if;
  if r.role = 'admin' then return true; end if;
  if r.role = 'regional_coordinator' then
    return public.po_rank(p_role) < public.po_rank(r.role)
       and ( (p_mission is not null and public.po_mission_regional(p_mission) = r.regional_id)
          or (p_mission is null and (p_regional = r.regional_id or p_regional is null)) );
  end if;
  if r.role = 'mission_coordinator' then
    return public.po_rank(p_role) < public.po_rank(r.role)
       and ( p_mission = r.mission_id
          or (p_mission is null and p_regional is null) );
  end if;
  return false;
end $$;

-- Os novos vínculos de escopo estão dentro do escopo do coordenador?
create or replace function public.po_scope_ok(p_regional uuid, p_mission uuid, p_new_sectors text[])
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.profiles%rowtype; s text;
begin
  select * into r from public.profiles where id = auth.uid();
  if not found then return false; end if;
  if r.role = 'admin' then return true; end if;
  if r.role = 'regional_coordinator' then
    if p_regional is not null and p_regional <> r.regional_id then return false; end if;
    if p_mission is not null and public.po_mission_regional(p_mission) is distinct from r.regional_id then return false; end if;
    foreach s in array coalesce(p_new_sectors, '{}') loop
      if s !~ '^[0-9a-fA-F-]{36}$' or public.po_sector_regional(s::uuid) is distinct from r.regional_id then return false; end if;
    end loop;
    return true;
  end if;
  if r.role = 'mission_coordinator' then
    if p_mission is not null and p_mission <> r.mission_id then return false; end if;
    if p_regional is not null and p_regional is distinct from public.po_mission_regional(r.mission_id) then return false; end if;
    foreach s in array coalesce(p_new_sectors, '{}') loop
      if s !~ '^[0-9a-fA-F-]{36}$' or public.po_sector_mission(s::uuid) is distinct from r.mission_id then return false; end if;
    end loop;
    return true;
  end if;
  return false;
end $$;

-- Código de acesso dentro do escopo do chamador (p_write = pode criar/alterar)
create or replace function public.po_code_ok(p_type text, p_target uuid, p_write boolean)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select case public.po_role()
    when 'admin' then true
    when 'regional_coordinator' then
      case p_type
        when 'regional' then not p_write and p_target = public.po_regional()
        when 'mission'  then public.po_mission_regional(p_target) = public.po_regional()
        when 'sector'   then public.po_sector_regional(p_target) = public.po_regional()
        else false end
    when 'mission_coordinator' then
      case p_type
        when 'mission' then not p_write and p_target = public.po_mission()
        when 'sector'  then public.po_sector_mission(p_target) = public.po_mission()
        else false end
    else false end
$$;

-- 2) Funções legadas reescritas (mesmos nomes/assinaturas, sem e-mail fixo) ----
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.po_is_admin()
$$;
create or replace function public.auth_user_role()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select public.po_role()
$$;
create or replace function public.can_edit_sector(p_sector_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.po_can_edit_sector(p_sector_id)
$$;

-- 3) Triggers de guarda ----------------------------------------------------
create or replace function public.po_guard_profiles()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_me text; v_uid uuid := auth.uid(); v_rank int; v_added text[];
begin
  if not public.po_untrusted() then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_me := public.po_role(); v_rank := public.po_rank(v_me);

  if tg_op = 'INSERT' then
    if v_me = 'admin' then return new; end if;
    -- auto-cadastro: nasce sempre como 'user', sem escopo e sem setores
    new.role := 'user'; new.regional_id := null; new.mission_id := null; new.allowed_sectors := '{}';
    return new;
  end if;

  if tg_op = 'DELETE' then
    if v_me <> 'admin' then raise exception 'Apenas administradores excluem perfis' using errcode = '42501'; end if;
    if old.role = 'admin' and not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
      raise exception 'O último administrador não pode ser excluído' using errcode = '42501';
    end if;
    return old;
  end if;

  -- UPDATE
  if new.id <> old.id then raise exception 'Não é permitido trocar o id do perfil' using errcode = '42501'; end if;

  if v_me = 'admin' then
    if old.role = 'admin' and new.role <> 'admin'
       and not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
      raise exception 'O último administrador não pode ser rebaixado' using errcode = '42501';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if old.id = v_uid then
    if new.role is distinct from old.role
       or new.regional_id is distinct from old.regional_id
       or new.mission_id is distinct from old.mission_id
       or new.allowed_sectors is distinct from old.allowed_sectors
       or new.email is distinct from old.email then
      raise exception 'Não é permitido alterar o próprio nível, escopo ou e-mail' using errcode = '42501';
    end if;
    new.updated_at := now();
    return new;
  end if;

  -- coordenador editando outro usuário
  if v_rank < 3 then raise exception 'Sem permissão para editar este perfil' using errcode = '42501'; end if;
  if public.po_rank(old.role) >= v_rank or public.po_rank(new.role) >= v_rank then
    raise exception 'Você só gerencia níveis abaixo do seu' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['role','regional_id','mission_id','allowed_sectors','updated_at'])
     is distinct from (to_jsonb(old) - array['role','regional_id','mission_id','allowed_sectors','updated_at']) then
    raise exception 'Coordenadores só alteram nível e escopo' using errcode = '42501';
  end if;
  v_added := array(select unnest(coalesce(new.allowed_sectors, '{}')) except select unnest(coalesce(old.allowed_sectors, '{}')));
  if not public.po_scope_ok(new.regional_id, new.mission_id, v_added) then
    raise exception 'Escopo fora da sua área' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists po_guard_profiles_trg on public.profiles;
create trigger po_guard_profiles_trg before insert or update or delete on public.profiles
  for each row execute function public.po_guard_profiles();

create or replace function public.po_guard_access_codes()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ok boolean;
begin
  if not public.po_untrusted() then return new; end if;

  if tg_op = 'INSERT' then
    new.id := upper(btrim(new.id));
    if length(new.id) < 6 then raise exception 'O código precisa ter ao menos 6 caracteres' using errcode = '22023'; end if;
    if new.type not in ('regional','mission','sector') then raise exception 'Tipo de código inválido' using errcode = '22023'; end if;
    v_ok := case new.type
         when 'regional' then exists (select 1 from public.regionals where id = new.target_id)
         when 'mission'  then exists (select 1 from public.missions  where id = new.target_id)
         else                 exists (select 1 from public.sectors   where id = new.target_id) end;
    if not v_ok then
      raise exception 'O destino do código não existe' using errcode = '22023';
    end if;
    if new.usage_limit is null or new.usage_limit < 1 or new.usage_limit > 1000 then
      raise exception 'O limite de usos deve ficar entre 1 e 1000' using errcode = '22023';
    end if;
    new.used_count := 0;
    new.created_by := coalesce(auth.jwt() ->> 'email', '');
    new.created_at := now();
    return new;
  end if;

  -- UPDATE: só o limite pode mudar
  if new.id is distinct from old.id or new.type is distinct from old.type
     or new.target_id is distinct from old.target_id or new.used_count is distinct from old.used_count
     or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'Só o limite de usos pode ser alterado' using errcode = '42501';
  end if;
  if new.usage_limit is null or new.usage_limit < 1 or new.usage_limit > 1000 then
    raise exception 'O limite de usos deve ficar entre 1 e 1000' using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists po_guard_access_codes_trg on public.access_codes;
create trigger po_guard_access_codes_trg before insert or update on public.access_codes
  for each row execute function public.po_guard_access_codes();

-- 4) RPC de resgate (único meio de usar um código) -------------------------
create or replace function public.po_redeem_access_code(p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
  v_code public.access_codes%rowtype;
  v_new text;
  v_cur int;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'message', 'Faça login para usar um código.');
  end if;
  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('success', false, 'message', 'Perfil não encontrado. Saia e entre novamente.');
  end if;
  select * into v_code from public.access_codes where id = upper(btrim(coalesce(p_code, ''))) for update;
  if not found then
    return jsonb_build_object('success', false, 'message', 'Código inválido ou inexistente');
  end if;
  if coalesce(v_code.used_count, 0) >= coalesce(v_code.usage_limit, 1) then
    return jsonb_build_object('success', false, 'message', 'Este código atingiu o limite máximo de usos');
  end if;
  if v_prof.role = 'admin' then
    return jsonb_build_object('success', false, 'message', 'Administradores não usam códigos de acesso.');
  end if;
  v_cur := public.po_rank(v_prof.role);

  perform set_config('po.rpc', 'on', true);

  if v_code.type = 'regional' then
    if not exists (select 1 from public.regionals where id = v_code.target_id) then
      perform set_config('po.rpc', 'off', true);
      return jsonb_build_object('success', false, 'message', 'O destino deste código não existe mais');
    end if;
    v_new := 'regional_coordinator';
    update public.profiles set role = v_new, regional_id = v_code.target_id, mission_id = null where id = v_uid;

  elsif v_code.type = 'mission' then
    if not exists (select 1 from public.missions where id = v_code.target_id) then
      perform set_config('po.rpc', 'off', true);
      return jsonb_build_object('success', false, 'message', 'O destino deste código não existe mais');
    end if;
    if v_cur > 3 then
      perform set_config('po.rpc', 'off', true);
      return jsonb_build_object('success', false, 'message', 'Seu nível atual já é superior ao deste código.');
    end if;
    v_new := 'mission_coordinator';
    update public.profiles
       set role = v_new, mission_id = v_code.target_id,
           regional_id = (select regional_id from public.missions where id = v_code.target_id)
     where id = v_uid;

  elsif v_code.type = 'sector' then
    if not exists (select 1 from public.sectors where id = v_code.target_id) then
      perform set_config('po.rpc', 'off', true);
      return jsonb_build_object('success', false, 'message', 'O destino deste código não existe mais');
    end if;
    v_new := case when v_cur >= 3 then v_prof.role else 'sector_coordinator' end;
    update public.profiles
       set role = v_new,
           allowed_sectors = array(select distinct e from unnest(
             array_append(coalesce(allowed_sectors, '{}'::text[]), v_code.target_id::text)) as e)
     where id = v_uid;
  else
    perform set_config('po.rpc', 'off', true);
    return jsonb_build_object('success', false, 'message', 'Tipo de código inválido');
  end if;

  update public.access_codes set used_count = coalesce(used_count, 0) + 1 where id = v_code.id;
  perform set_config('po.rpc', 'off', true);
  return jsonb_build_object('success', true, 'message', 'Sucesso! Você agora é ' || v_new || '.', 'new_role', v_new);
end $$;

-- Envelope de compatibilidade: o front antigo chama join_with_code
create or replace function public.join_with_code(code_val text)
returns json language sql security definer set search_path = public, pg_temp as $$
  select public.po_redeem_access_code(code_val)::json
$$;

-- 5) Policies por escopo ---------------------------------------------------
-- regionals
create policy po_regionals_select on public.regionals for select to authenticated
  using (public.po_can_see_regional(id));
create policy po_regionals_admin on public.regionals for all to authenticated
  using (public.po_is_admin()) with check (public.po_is_admin());

-- missions
create policy po_missions_select on public.missions for select to authenticated
  using (public.po_can_see_mission(id));
create policy po_missions_insert on public.missions for insert to authenticated
  with check (public.po_is_admin() or (public.po_role() = 'regional_coordinator' and regional_id = public.po_regional()));
create policy po_missions_update on public.missions for update to authenticated
  using (public.po_is_admin() or (public.po_role() = 'regional_coordinator' and regional_id = public.po_regional()))
  with check (public.po_is_admin() or (public.po_role() = 'regional_coordinator' and regional_id = public.po_regional()));
create policy po_missions_delete on public.missions for delete to authenticated
  using (public.po_is_admin() or (public.po_role() = 'regional_coordinator' and regional_id = public.po_regional()));

-- sectors
create policy po_sectors_select on public.sectors for select to authenticated
  using (public.po_can_edit_sector(id) or public.po_can_mission(mission_id));
create policy po_sectors_insert on public.sectors for insert to authenticated
  with check (public.po_can_mission(mission_id));
create policy po_sectors_update on public.sectors for update to authenticated
  using (public.po_can_mission(mission_id)) with check (public.po_can_mission(mission_id));
create policy po_sectors_delete on public.sectors for delete to authenticated
  using (public.po_can_mission(mission_id));

-- events
create policy po_events_all on public.events for all to authenticated
  using (public.po_can_edit_sector(sector_id)) with check (public.po_can_edit_sector(sector_id));

-- transactions (o evento ligado precisa ser do mesmo setor)
create policy po_transactions_all on public.transactions for all to authenticated
  using (public.po_can_edit_sector(sector_id))
  with check (public.po_can_edit_sector(sector_id)
              and (event_id is null or public.po_event_sector(event_id) is not distinct from sector_id));

-- profiles
create policy po_profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.po_is_admin() or public.po_profile_manageable(role, regional_id, mission_id));
-- auto-cadastro: só o próprio id e só com o e-mail do próprio JWT (o gatilho força role 'user')
create policy po_profiles_insert on public.profiles for insert to authenticated
  with check (public.po_is_admin()
              or (id = auth.uid() and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))));
create policy po_profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.po_is_admin() or public.po_profile_manageable(role, regional_id, mission_id))
  with check (id = auth.uid() or public.po_is_admin() or public.po_profile_manageable(role, regional_id, mission_id));
create policy po_profiles_delete on public.profiles for delete to authenticated
  using (public.po_is_admin());

-- access_codes
create policy po_codes_select on public.access_codes for select to authenticated
  using (public.po_code_ok(type, target_id, false));
create policy po_codes_insert on public.access_codes for insert to authenticated
  with check (public.po_code_ok(type, target_id, true));
create policy po_codes_update on public.access_codes for update to authenticated
  using (public.po_code_ok(type, target_id, true)) with check (public.po_code_ok(type, target_id, true));
create policy po_codes_delete on public.access_codes for delete to authenticated
  using (public.po_code_ok(type, target_id, true));

-- 6) Privilégios -----------------------------------------------------------
revoke all on public.regionals, public.missions, public.sectors, public.events, public.transactions,
              public.profiles, public.access_codes from anon;
do $$
begin
  if to_regclass('public.integration_keys') is not null then
    execute 'revoke all on public.integration_keys from anon, authenticated';
  end if;
  if to_regclass('public.po_integration_keys') is not null then
    execute 'revoke all on public.po_integration_keys from anon, authenticated';
  end if;
end $$;

do $$
declare f text;
begin
  -- helpers: só usuários logados executam (as policies precisam)
  foreach f in array array[
    'po_role()','po_regional()','po_mission()','po_sectors()','po_is_admin()',
    'po_mission_regional(uuid)','po_sector_mission(uuid)','po_sector_regional(uuid)','po_event_sector(uuid)',
    'po_can_mission(uuid)','po_can_see_mission(uuid)','po_can_see_regional(uuid)','po_can_edit_sector(uuid)',
    'po_profile_manageable(text,uuid,uuid)','po_scope_ok(uuid,uuid,text[])','po_code_ok(text,uuid,boolean)',
    'po_rank(text)','po_untrusted()','is_admin()','auth_user_role()','can_edit_sector(uuid)',
    'po_redeem_access_code(text)','join_with_code(text)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- triggers: ninguém chama direto
  foreach f in array array['po_guard_profiles()','po_guard_access_codes()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  -- checagem de chave é interna (po_integration_budget roda como dono e continua válida)
  if to_regprocedure('public.po_integration_check(text)') is not null then
    execute 'revoke all on function public.po_integration_check(text) from public, anon, authenticated';
  end if;
end $$;

-- demais funções auth_user_* herdadas: search_path fixo e sem anon
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and p.proname like 'auth\_user\_%'
             and p.proname <> 'auth_user_role'
  loop
    execute format('alter function %s set search_path = public, pg_temp', r.sig);
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;

-- 7) Administradores atuais ------------------------------------------------
-- Até aqui o app tratava estes dois e-mails como admin (lista fixa no navegador),
-- e esse código foi removido. Mantém quem já tem perfil como admin; não cria
-- ninguém e não altera outros perfis. Roda como postgres (SQL Editor): é confiável.
update public.profiles set role = 'admin'
 where lower(email) in ('barbosma3@gmail.com', 'barbosma1@gmail.com') and role is distinct from 'admin';

commit;
