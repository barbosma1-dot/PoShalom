import React, { useEffect, useState } from 'react';
import { HandCoins, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { cn, formatCurrency } from '../lib/utils';

interface Month {
  month: number;
  po_revenue_planned: number; po_revenue_actual: number;
  benfeitor_previsto: number; benfeitor_realizado: number;
  comunhao_previsto: number; comunhao_realizado: number;
  benfeitoria_previsto: number; benfeitoria_realizado: number;
  diff_previsto: number | null; diff_realizado: number | null;
  status: 'conciliado' | 'divergente' | 'sem_dados_benfeitor';
}
interface MissionRec {
  mission_id: string; mission_name: string; snapshot_calculated_at: string | null; months: Month[];
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export default function BenfeitorCard({ year, missionId }: { year: number; missionId: string | null }) {
  const [years, setYears] = useState<number[]>([]);
  const [y, setY] = useState<number>(year);
  const [data, setData] = useState<MissionRec[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  // anos com dados do Benfeitor (RLS já limita ao escopo do usuário)
  useEffect(() => {
    (async () => {
      const { data: rows } = await supabase.from('po_benfeitor_snapshot').select('year');
      const ys = Array.from(new Set((rows ?? []).map((r: any) => Number(r.year)))).sort((a, b) => b - a);
      setYears(ys);
      setY(ys.includes(year) ? year : (ys[0] ?? year));
    })();
  }, [year]);

  useEffect(() => {
    let alive = true;
    setLoading(true); setErr('');
    supabase.rpc('po_benfeitor_reconcile', { p_year: y, p_mission: missionId }).then(({ data, error }) => {
      if (!alive) return;
      if (error) { setErr('Não foi possível carregar os dados do Benfeitor.'); setData(null); }
      else setData((data as any)?.missions ?? []);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [y, missionId]);

  if (!loading && !err && data && data.length === 0 && years.length === 0) return null; // sem acesso/sem dados: não mostra

  return (
    <div className="max-w-7xl mx-auto mt-8 bg-white rounded-3xl border border-slate-200 p-5 md:p-8 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700"><HandCoins size={22} /></div>
          <div>
            <h3 className="text-xl font-display font-bold text-slate-900">Benfeitor da Paz</h3>
            <p className="text-xs text-slate-500">Comunhão de bens e Benfeitoria · somente leitura · valores agregados</p>
          </div>
        </div>
        {years.length > 0 && (
          <div className="flex gap-2">
            {years.map(a => (
              <button key={a} onClick={() => setY(a)}
                className={cn('px-3 py-1.5 rounded-xl text-sm font-bold', a === y ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600')}>{a}</button>
            ))}
          </div>
        )}
      </div>

      {loading && <div className="flex items-center gap-2 text-slate-500 py-6"><Loader2 className="animate-spin" size={18} /> Carregando…</div>}
      {err && <p className="text-sm text-red-600 py-4">{err}</p>}

      {!loading && !err && data?.map(m => {
        const tot = m.months.reduce((a, x) => ({
          prev: a.prev + n(x.benfeitor_previsto), real: a.real + n(x.benfeitor_realizado),
          cp: a.cp + n(x.comunhao_previsto), cr: a.cr + n(x.comunhao_realizado),
          bp: a.bp + n(x.benfeitoria_previsto), br: a.br + n(x.benfeitoria_realizado),
        }), { prev: 0, real: 0, cp: 0, cr: 0, bp: 0, br: 0 });
        const pct = tot.prev > 0 ? Math.round((tot.real / tot.prev) * 100) : 0;
        const has = m.months.some(x => x.status !== 'sem_dados_benfeitor');
        return (
          <div key={m.mission_id} className="mt-4">
            <p className="font-bold text-slate-800 mb-3">{m.mission_name.trim()} · {y}</p>
            {!has ? <p className="text-sm text-slate-500">Sem dados do Benfeitor para {y}.</p> : (<>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                <Box label="Previsto" value={formatCurrency(tot.prev)} sub={`Comunhão ${formatCurrency(tot.cp)} · Benfeitoria ${formatCurrency(tot.bp)}`} />
                <Box label="Realizado" value={formatCurrency(tot.real)} sub={`Comunhão ${formatCurrency(tot.cr)} · Benfeitoria ${formatCurrency(tot.br)}`} />
                <Box label="Execução" value={`${pct}%`} sub={`Diferença ${formatCurrency(tot.real - tot.prev)}`} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[560px]">
                  <thead><tr className="text-left text-slate-500 text-xs uppercase">
                    <th className="py-2 pr-3">Mês</th><th className="pr-3">Comunhão prev.</th><th className="pr-3">Comunhão real.</th>
                    <th className="pr-3">Benfeitoria prev.</th><th className="pr-3">Benfeitoria real.</th><th>Total real.</th>
                  </tr></thead>
                  <tbody>
                    {m.months.map(x => x.status === 'sem_dados_benfeitor' ? null : (
                      <tr key={x.month} className="border-t border-slate-100">
                        <td className="py-2 pr-3 font-bold">{MONTHS[x.month - 1]}</td>
                        <td className="pr-3">{formatCurrency(n(x.comunhao_previsto))}</td>
                        <td className="pr-3">{formatCurrency(n(x.comunhao_realizado))}</td>
                        <td className="pr-3">{formatCurrency(n(x.benfeitoria_previsto))}</td>
                        <td className="pr-3">{formatCurrency(n(x.benfeitoria_realizado))}</td>
                        <td className="font-bold">{formatCurrency(n(x.benfeitor_realizado))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-400 mt-3">
                Atualizado em {m.snapshot_calculated_at ? new Date(m.snapshot_calculated_at).toLocaleString('pt-BR') : '—'}.
                A receita registrada no PO ({formatCurrency(m.months.reduce((s, x) => s + n(x.po_revenue_actual), 0))} realizada) é comparada lado a lado, mas pode incluir outras fontes.
              </p>
            </>)}
          </div>
        );
      })}
    </div>
  );
}

function Box({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4">
      <p className="text-xs uppercase text-slate-500 font-bold">{label}</p>
      <p className="text-2xl font-display font-bold text-slate-900">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </div>
  );
}
