-- Desfaz a Tarefa 01 do PO (volta ao estado SEM travas). USE SÓ EM EMERGÊNCIA:
-- deixa as tabelas do PO abertas a qualquer usuário logado, como antes.
begin;
drop trigger if exists po_guard_profiles_trg on public.profiles;
drop trigger if exists po_guard_access_codes_trg on public.access_codes;
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public' and policyname like 'po\_%'
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;
create policy po_rollback_all on public.regionals    for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.missions     for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.sectors      for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.events       for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.transactions for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.profiles     for all to authenticated using (true) with check (true);
create policy po_rollback_all on public.access_codes for all to authenticated using (true) with check (true);
grant select, insert, update, delete on public.regionals, public.missions, public.sectors, public.events,
  public.transactions, public.profiles, public.access_codes to authenticated;
commit;
-- As funções po_* e a RPC po_redeem_access_code podem ficar no banco sem efeito.
