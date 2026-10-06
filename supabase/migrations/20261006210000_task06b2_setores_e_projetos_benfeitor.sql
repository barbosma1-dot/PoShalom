-- Tarefa 06b (parte 2): (1) setores do catálogo (Providência, Livraria, ministérios) com área;
-- (2) dados do Benfeitor viram projetos do setor Providência, um por mês/ano, com 2 itens de receita:
--     "Comunhão de Bens" e "Benfeitor da Paz". Idempotente; não apaga dados; não toca em transactions.

-- 1. Setores por missão (só cria o que não existe, comparando nome sem acento/caixa)
create or replace function public.po_norm_name(t text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select translate(lower(btrim(coalesce(t,''))), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc')
$$;

do $$
declare m record; r record;
begin
  for m in select id from public.missions loop
    for r in select * from (values
      ('Providência','financeiro'),('Financeiro','financeiro'),('Setores Produtivos','financeiro'),
      ('Jurídico','financeiro'),('Lanchonete','financeiro'),('Livraria','financeiro'),('Estrutura CEV','financeiro'),
      ('PJJ','apostolico'),('Pastoreio','apostolico'),('Primeiro Anúncio','apostolico'),('Artes','apostolico'),
      ('Liturgia','apostolico'),('Música','apostolico'),('Teatro e Dança','apostolico'),('Produção','apostolico'),
      ('Evangelização','apostolico'),('Servos de Seminário','apostolico'),('Oração e Aconselhamento','apostolico'),
      ('Intercessão','apostolico'),('Promoção Humana','apostolico'),('Eventos','apostolico'),('Comunicação','apostolico')
    ) as v(nome, area) loop
      if not exists (select 1 from public.sectors s where s.mission_id = m.id and public.po_norm_name(s.name) = public.po_norm_name(r.nome)) then
        insert into public.sectors (mission_id, name, area) values (m.id, r.nome, r.area);
      else
        update public.sectors s set area = r.area
         where s.mission_id = m.id and public.po_norm_name(s.name) = public.po_norm_name(r.nome) and s.area is null;
      end if;
    end loop;
  end loop;
end $$;

-- 2. Snapshot do Benfeitor -> projetos do setor Providência
create or replace function public.po_sync_benfeitor_projects(p_year integer default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  l record; y record; v_sec uuid; v_secname text; v_ev uuid; v_old jsonb; v_keep jsonb; v_items jsonb;
  v_n int := 0; v_date text;
  v_months text[] := array['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  cp numeric; cr numeric; bp numeric; br numeric; cl numeric; bl numeric;
begin
  for l in select external_id, po_id from public.po_entity_links where app = 'benfeitor' and entity_type = 'mission' loop
    select id, name into v_sec, v_secname from public.sectors
     where mission_id = l.po_id and public.po_norm_name(name) = 'providencia' limit 1;
    if v_sec is null then
      insert into public.sectors (mission_id, name, area) values (l.po_id, 'Providência', 'financeiro') returning id, name into v_sec, v_secname;
    end if;
    for y in select distinct year, month from public.po_benfeitor_snapshot
              where mission_ext_id = l.external_id and (p_year is null or year = p_year) loop
      select coalesce(sum(previsto) filter (where kind='comunhao'),0), coalesce(sum(realizado) filter (where kind='comunhao'),0),
             coalesce(sum(previsto) filter (where kind='benfeitoria'),0), coalesce(sum(realizado) filter (where kind='benfeitoria'),0)
        into cp, cr, bp, br
        from public.po_benfeitor_snapshot where mission_ext_id = l.external_id and year = y.year and month = y.month;
      select coalesce(sum(realizado) filter (where kind='comunhao'),0), coalesce(sum(realizado) filter (where kind='benfeitoria'),0)
        into cl, bl
        from public.po_benfeitor_snapshot where mission_ext_id = l.external_id and year = y.year - 1 and month = y.month;
      v_date := format('%s-%s-01', y.year, lpad(y.month::text, 2, '0'));
      select id, items into v_ev, v_old from public.events
       where sector_id = v_sec and year = y.year and date = v_date and name = 'Benfeitor da Paz — ' || v_months[y.month] limit 1;
      v_keep := coalesce((select jsonb_agg(x) from jsonb_array_elements(case when jsonb_typeof(v_old) = 'array' then v_old else '[]'::jsonb end) x
                           where x->>'id' not in ('bp-comunhao','bp-benfeitoria')), '[]'::jsonb);
      v_items := jsonb_build_array(
        jsonb_build_object('id','bp-comunhao','description','Comunhão de Bens','sector',v_secname,'type','revenue','category','receita',
                           'plannedAmount',cp,'actualAmount',cr,'lastYearAmount',cl),
        jsonb_build_object('id','bp-benfeitoria','description','Benfeitor da Paz','sector',v_secname,'type','revenue','category','receita',
                           'plannedAmount',bp,'actualAmount',br,'lastYearAmount',bl)) || v_keep;
      if v_ev is null then
        insert into public.events (sector_id, name, date, year, type, items)
        values (v_sec, 'Benfeitor da Paz — ' || v_months[y.month], v_date, y.year, 'Setor', v_items);
      else
        update public.events set items = v_items where id = v_ev;
      end if;
      v_n := v_n + 1;
    end loop;
  end loop;
  return jsonb_build_object('projects', v_n);
end $$;
revoke all on function public.po_sync_benfeitor_projects(integer) from public, anon, authenticated;
grant execute on function public.po_sync_benfeitor_projects(integer) to service_role;

-- a ingestão passa a atualizar os projetos sempre que chegam dados novos
do $$
declare d text;
begin
  d := pg_get_functiondef('public.po_benfeitor_ingest(text,integer,text,timestamptz,jsonb,text)'::regprocedure);
  if position('po_sync_benfeitor_projects' in d) = 0 then
    d := replace(d, '  insert into public.po_audit_log', E'  perform public.po_sync_benfeitor_projects(p_year);\n  insert into public.po_audit_log');
    execute d;
  end if;
end $$;

select public.po_sync_benfeitor_projects(null);
