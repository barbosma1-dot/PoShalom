-- PEDIDO DE MUDANÇA AO BENFEITOR DA PAZ (o PO NÃO alterou o Benfeitor).
-- Rodar no SQL Editor do Supabase do BENFEITOR (projeto "BP e CB"). Idempotente. Não altera dados. Só LÊ.
-- Entrega ao PO apenas AGREGADOS por missão/mês (LGPD: sem nomes, CPF ou valores individuais).
-- [CONFIRMAR] reutiliza benfeitor_integration_check(p_key) (a mesma de benfeitor_integration_roster).
-- Fonte (conforme supabase-schema.sql do Benfeitor):
--   previsto comunhão  = metas_providencia (secao CAL_10 + CAL_5 + OBRA_10), por ano/mês
--   previsto benfeitoria = metas_providencia (secao BENFEITOR)
--   realizado comunhão = lancamentos_cb (valor_10 + valor_5) pelo mês de data_recebimento; realizado_10 / realizado_5 separados
--   realizado benfeitoria = benfeitorias.valor pelo mês de data
-- [CONFIRMAR COM O DONO] se OBRA_10 deve somar na comunhão (aqui soma) e se a data de competência é data_recebimento.

do $$
begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                  where n.nspname = 'public' and p.proname = 'benfeitor_integration_check') then
    raise exception 'benfeitor_integration_check não existe neste banco. Informe o nome da função de chave usada pelas RPCs de integração.';
  end if;
end $$;

create or replace function public.benfeitor_integration_po_snapshot(p_key text, p_year integer)
returns jsonb language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
begin
  if not public.benfeitor_integration_check(p_key) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_year is null or p_year not between 2000 and 2100 then
    raise exception 'ano inválido' using errcode = '22023';
  end if;

  return jsonb_build_object(
    'year', p_year,
    'calculated_at', now(),
    'rows', coalesce((
      with
      cprev as (select missao_id, mes, sum(valor_previsto) v from public.metas_providencia
                 where ano = p_year and secao in ('CAL_10','CAL_5','OBRA_10') group by 1, 2),
      bprev as (select missao_id, mes, sum(valor_previsto) v from public.metas_providencia
                 where ano = p_year and secao = 'BENFEITOR' group by 1, 2),
      creal as (select missao_id, extract(month from data_recebimento)::int mes,
                       sum(valor_10 + valor_5) r, sum(valor_10) r10, sum(valor_5) r5, count(*)::int n
                  from public.lancamentos_cb
                 where data_recebimento is not null and extract(year from data_recebimento) = p_year group by 1, 2),
      breal as (select missao_id, extract(month from data)::int mes, sum(coalesce(valor, 0)) r, count(*)::int n
                  from public.benfeitorias
                 where extract(year from data) = p_year group by 1, 2),
      ckeys as (select missao_id, mes from cprev union select missao_id, mes from creal),
      bkeys as (select missao_id, mes from bprev union select missao_id, mes from breal),
      rows as (
        select k.missao_id, k.mes, 'comunhao'::text kind,
               coalesce(p.v, 0) previsto, coalesce(r.r, 0) realizado, r.r10, r.r5, r.n
          from ckeys k
          left join cprev p on p.missao_id = k.missao_id and p.mes = k.mes
          left join creal r on r.missao_id = k.missao_id and r.mes = k.mes
        union all
        select k.missao_id, k.mes, 'benfeitoria',
               coalesce(p.v, 0), coalesce(r.r, 0), null::numeric, null::numeric, r.n
          from bkeys k
          left join bprev p on p.missao_id = k.missao_id and p.mes = k.mes
          left join breal r on r.missao_id = k.missao_id and r.mes = k.mes
      )
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'mission_id', x.missao_id, 'mission_name', mi.nome, 'month', x.mes, 'kind', x.kind,
               'previsto', x.previsto, 'realizado', x.realizado,
               'realizado_10', x.r10, 'realizado_5', x.r5, 'lancamentos', x.n))
             order by mi.nome, x.mes, x.kind)
        from rows x join public.missoes mi on mi.id = x.missao_id
       where x.mes between 1 and 12
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.benfeitor_integration_po_snapshot(text, integer) from public;
grant execute on function public.benfeitor_integration_po_snapshot(text, integer) to anon, authenticated, service_role;
