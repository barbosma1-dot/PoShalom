-- Tarefa 07 — Integração PO ↔ Portal Shalom (identidade + SSO por código de uso único)
-- Já aplicada no banco real (versão 20261006154642). Idempotente.
-- O PO é dono do código SSO e do resgate. O Portal só PEDE a emissão (chave inbound sso:issue)
-- e lê identidade (chave outbound identity:read). Nenhum token de sessão trafega em URL.

-- 1) Escopo sso:issue: somente app 'portal', direção 'inbound'
create or replace function public.po_key_scopes_ok(p_app text, p_direction text, p_scopes text[])
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_app in ('pa','wop','benfeitor','portal')
     and p_direction in ('inbound','outbound')
     and p_scopes is not null and cardinality(p_scopes) > 0
     and p_scopes <@ array['budget:read','projection:read','identity:read','identity:link','snapshot:write','sso:issue']
     and case p_direction
           when 'inbound'  then p_scopes <@ array['identity:link']
                             or (p_app = 'benfeitor' and p_scopes <@ array['identity:link','snapshot:write'])
                             or (p_app = 'portal'    and p_scopes <@ array['identity:link','sso:issue'])
           else p_scopes <@ array['budget:read','projection:read','identity:read']
         end
$$;

-- 2) Códigos de uso único (somente hash; nada de texto puro)
create table if not exists public.po_sso_codes (
  id          uuid primary key default gen_random_uuid(),
  code_hash   text not null unique,
  po_user_id  uuid not null,
  email       text not null,
  origin_app  text not null default 'portal',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz
);
create index if not exists po_sso_codes_user_idx on public.po_sso_codes (po_user_id, created_at desc);
alter table public.po_sso_codes enable row level security;  -- sem policies: só funções SECURITY DEFINER
revoke all on public.po_sso_codes from anon, authenticated, public;

-- 3) Identidade (somente leitura) para o Portal
create or replace function public.po_portal_identity(p_key text, p_external_user text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
begin
  if not public.po_key_ok(p_key, 'portal', 'outbound', 'identity:read') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  return public.po_identity_core('portal', p_external_user);
end $$;

-- 4) Emissão do código (chamada pelo servidor do Portal; 60 s; 5/min por usuário; admin bloqueado)
create or replace function public.po_portal_sso_issue(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_email text := lower(btrim(coalesce(p_email,''))); v_p record; v_code text; v_recent int;
begin
  if not public.po_key_ok(p_key, 'portal', 'inbound', 'sso:issue') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  delete from public.po_sso_codes where expires_at < now() - interval '1 hour';
  if v_email = '' then return jsonb_build_object('status','invalid_email'); end if;
  select id, role into v_p from public.profiles where lower(email) = v_email limit 1;
  if v_p.id is null then return jsonb_build_object('status','not_found'); end if;
  if v_p.role = 'admin' then
    insert into public.po_audit_log(actor, action, table_name, record_id, details)
    values (null, 'SSO_BLOCKED', 'po_sso_codes', v_p.id::text, jsonb_build_object('app','portal','reason','admin'));
    return jsonb_build_object('status','admin_not_allowed');
  end if;
  select count(*) into v_recent from public.po_sso_codes where po_user_id = v_p.id and created_at > now() - interval '1 minute';
  if v_recent >= 5 then return jsonb_build_object('status','rate_limited'); end if;
  v_code := 'possso_' || encode(gen_random_bytes(24), 'hex');
  insert into public.po_sso_codes(code_hash, po_user_id, email, expires_at)
  values (encode(digest(v_code,'sha256'),'hex'), v_p.id, v_email, now() + interval '60 seconds');
  insert into public.po_audit_log(actor, action, table_name, record_id, details)
  values (null, 'SSO_ISSUE', 'po_sso_codes', v_p.id::text, jsonb_build_object('app','portal'));
  return jsonb_build_object('status','ok','code',v_code,'expires_in',60);
end $$;

-- 5) Resgate (só service_role, chamado pela Function do PO)
create or replace function public.po_sso_redeem(p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v_row record;
begin
  update public.po_sso_codes set used_at = now()
   where code_hash = encode(digest(coalesce(p_code,''),'sha256'),'hex')
     and used_at is null and expires_at > now()
  returning po_user_id, email into v_row;
  if v_row.po_user_id is null then
    raise exception 'invalid_or_expired' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles where id = v_row.po_user_id and role = 'admin') then
    raise exception 'invalid_or_expired' using errcode = '42501';
  end if;
  insert into public.po_audit_log(actor, action, table_name, record_id, details)
  values (v_row.po_user_id, 'SSO_REDEEM', 'po_sso_codes', v_row.po_user_id::text, jsonb_build_object('app','portal'));
  return jsonb_build_object('user_id', v_row.po_user_id, 'email', v_row.email);
end $$;

-- 6) Privilégios
revoke all on function public.po_sso_redeem(text) from public, anon, authenticated;
grant execute on function public.po_sso_redeem(text) to service_role;
revoke all on function public.po_portal_identity(text, text) from public;
grant execute on function public.po_portal_identity(text, text) to anon, authenticated, service_role;
revoke all on function public.po_portal_sso_issue(text, text) from public;
grant execute on function public.po_portal_sso_issue(text, text) to anon, authenticated, service_role;
