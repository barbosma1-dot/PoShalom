-- Regressão: a migration task06d_catalogo_canonico redefiniu po_key_scopes_ok sem 'sso:issue', impedindo emitir a chave do Portal.
-- Restaura 'sso:issue' (somente portal/inbound) mantendo catalog:link, catalog:read e snapshot:write do Benfeitor.
create or replace function public.po_key_scopes_ok(p_app text, p_direction text, p_scopes text[])
returns boolean language sql immutable set search_path = public, pg_temp as $$
  select p_app in ('pa','wop','benfeitor','portal')
     and p_direction in ('inbound','outbound')
     and p_scopes is not null and cardinality(p_scopes) > 0
     and case p_direction
           when 'inbound'  then p_scopes <@ array['identity:link','catalog:link']
                                or (p_app = 'benfeitor' and p_scopes <@ array['identity:link','catalog:link','snapshot:write'])
                                or (p_app = 'portal'    and p_scopes <@ array['identity:link','catalog:link','sso:issue'])
           else p_scopes <@ array['budget:read','projection:read','identity:read','catalog:read']
         end
$$;
