import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownRight, ArrowUpRight, BarChart3, Calendar, CalendarClock, Loader2, PieChart as PieChartIcon,
  Sparkles, Target, Trash2, TrendingDown, TrendingUp, TriangleAlert, Wallet,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { cn, formatCurrency, calculatePercentageChange } from '../lib/utils';
import type { Event } from '../types';

export interface DashboardSummary {
  totalPlannedRevenue: number; totalActualRevenue: number;
  totalRevenueOnly: number; totalRevenuePlanned: number;
  totalSalesOnly: number; totalSalesPlanned: number;
  totalPlannedExpense: number; totalActualExpense: number;
  totalCostsOnly: number; totalCostsPlanned: number;
  totalExpensesOnly: number; totalExpensesPlanned: number;
  totalLastYearExpense: number; netPlanned: number; netActual: number;
  eventRevenue: number; eventExpense: number; sectorRevenue: number; sectorExpense: number;
}

interface Props {
  contextLabel: string;
  selectedYear: number;
  years: number[];
  onYearChange: (year: number) => void;
  canManage: boolean;
  onDeleteYear: () => void;
  isDeletingYear: boolean;
  showAiButton: boolean;
  onGenerateAi: () => void;
  isGeneratingAi: boolean;
  summary: DashboardSummary;
  sectorData: { name: string; value: number }[];
  events: Event[];
  onOpenEvent: (eventId: string) => void;
}

// Paleta da marca (verde PO Shalom) + apoio dourado e neutros
const PALETTE = ['#066233', '#138a52', '#44b07b', '#c9a24a', '#0f766e', '#7dcda3', '#64748b', '#b45309'];
const GREEN = '#066233';
const GREEN_SOFT = '#7dcda3';
const ROSE = '#e11d48';
const tooltipStyle = { borderRadius: 16, border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' };

const pct = (value: number, base: number) => (base > 0 ? (value / base) * 100 : 0);

function Kpi({ title, value, planned, icon, tone, kind }: {
  title: string; value: number; planned: number; icon: React.ReactNode;
  tone: 'green' | 'blue' | 'amber' | 'rose'; kind: 'revenue' | 'expense';
}) {
  const diff = calculatePercentageChange(value, planned);
  const good = kind === 'revenue' ? diff >= 0 : diff <= 0;
  const toneBg = { green: 'bg-emerald-50', blue: 'bg-sky-50', amber: 'bg-amber-50', rose: 'bg-rose-50' }[tone];
  return (
    <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
      <div className="flex justify-between items-start mb-3">
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', toneBg)}>{icon}</div>
        <span className={cn('flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full',
          good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600')}>
          {diff >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {Math.abs(diff).toFixed(1)}%
        </span>
      </div>
      <p className="text-sm text-slate-500">{title}</p>
      <p className="text-2xl font-bold text-slate-900 mt-0.5">{formatCurrency(value)}</p>
      <p className="text-xs text-slate-400 mt-1">Meta: {formatCurrency(planned)}</p>
    </div>
  );
}

function Panel({ title, icon, children, className }: { title: string; icon: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm', className)}>
      <h3 className="text-lg font-display font-bold mb-5 flex items-center gap-2 text-slate-900">
        <span className="text-indigo-600">{icon}</span>{title}
      </h3>
      {children}
    </section>
  );
}

export default function DashboardView(p: Props) {
  const s = p.summary;

  const execution = pct(s.totalActualExpense, s.totalPlannedExpense);
  const revenueReach = pct(s.totalActualRevenue, s.totalPlannedRevenue);

  const comparison = useMemo(() => ([
    { name: 'Receitas', Planejado: s.totalRevenuePlanned, Realizado: s.totalRevenueOnly },
    { name: 'Vendas', Planejado: s.totalSalesPlanned, Realizado: s.totalSalesOnly },
    { name: 'Custos', Planejado: s.totalCostsPlanned, Realizado: s.totalCostsOnly },
    { name: 'Despesas', Planejado: s.totalExpensesPlanned, Realizado: s.totalExpensesOnly },
  ]), [s]);

  const sectors = useMemo(() => [...p.sectorData].filter(d => d.value > 0).sort((a, b) => b.value - a.value), [p.sectorData]);
  const sectorsTotal = sectors.reduce((acc, d) => acc + d.value, 0);

  const eventStats = useMemo(() => p.events.map(e => {
    const planned = e.items.filter(i => i.type === 'expense').reduce((a, i) => a + i.plannedAmount, 0);
    const actual = e.items.filter(i => i.type === 'expense').reduce((a, i) => a + i.actualAmount, 0);
    return { id: e.id, name: e.name, date: e.date, planned, actual, progress: pct(actual, planned) };
  }), [p.events]);

  const overBudget = useMemo(
    () => eventStats.filter(e => e.planned > 0 && e.actual > e.planned).sort((a, b) => b.progress - a.progress).slice(0, 5),
    [eventStats],
  );
  const upcoming = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return eventStats
      .filter(e => e.date && new Date(e.date) >= today)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 5);
  }, [eventStats]);

  const hasData = p.events.length > 0;
  const netPositive = s.netActual >= 0;
  const execColor = execution > 100 ? ROSE : execution > 85 ? '#c9a24a' : GREEN;

  return (
    <motion.div key="dashboard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
      {/* Cabeçalho da marca */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-indigo-900 text-white p-6 sm:p-8 mb-6 shadow-lg">
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/5" />
        <div className="absolute right-24 -bottom-16 w-48 h-48 rounded-full bg-white/5" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <img src="/logo.png" alt="PO Shalom" className="w-14 h-14 rounded-2xl shadow-md ring-2 ring-white/20" />
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-indigo-200">PO Shalom · Planejamento Orçamentário</p>
              <h2 className="text-3xl sm:text-4xl font-display font-bold leading-tight">Dashboard</h2>
              <p className="text-indigo-100 text-sm mt-1">
                {p.contextLabel} · {p.selectedYear === -1 ? 'Todos os anos' : p.selectedYear}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {p.showAiButton && (
              <button onClick={p.onGenerateAi} disabled={p.isGeneratingAi}
                className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded-xl transition-colors text-sm font-bold disabled:opacity-50">
                {p.isGeneratingAi ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                Gerar Dados com IA
              </button>
            )}
            <div className="flex items-center gap-2 bg-white text-slate-700 rounded-xl px-3 py-1.5 shadow-sm">
              <Calendar size={16} className="text-slate-400" />
              <select value={p.selectedYear} onChange={e => p.onYearChange(Number(e.target.value))}
                className="bg-transparent border-none text-sm font-bold focus:ring-0 outline-none cursor-pointer">
                {p.years.map(y => <option key={y} value={y}>{y === -1 ? 'Todos os Anos' : y}</option>)}
              </select>
              {p.canManage && p.selectedYear !== -1 && (
                <button onClick={p.onDeleteYear} disabled={p.isDeletingYear} title="Excluir este ano"
                  className="ml-1 text-slate-300 hover:text-rose-600 transition-colors disabled:opacity-50">
                  {p.isDeletingYear ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Saldo + indicadores de execução */}
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-4 mt-7">
          <div className="md:col-span-1 bg-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100 flex items-center gap-2"><Wallet size={16} /> Saldo líquido realizado</p>
            <p className="text-3xl font-bold mt-1">{formatCurrency(s.netActual)}</p>
            <p className="text-xs text-indigo-200 mt-1">Meta: {formatCurrency(s.netPlanned)} · {netPositive ? 'superávit' : 'déficit'}</p>
          </div>
          <div className="bg-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100 flex items-center gap-2"><Target size={16} /> Execução das despesas</p>
            <p className="text-3xl font-bold mt-1">{execution.toFixed(0)}%</p>
            <div className="h-2 rounded-full bg-white/15 mt-3 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: `${Math.min(execution, 100)}%`, background: execution > 100 ? '#fda4af' : '#fff' }} />
            </div>
            <p className="text-xs text-indigo-200 mt-2">{formatCurrency(s.totalActualExpense)} de {formatCurrency(s.totalPlannedExpense)}</p>
          </div>
          <div className="bg-white/10 rounded-2xl p-5">
            <p className="text-sm text-indigo-100 flex items-center gap-2"><TrendingUp size={16} /> Meta de receitas</p>
            <p className="text-3xl font-bold mt-1">{revenueReach.toFixed(0)}%</p>
            <div className="h-2 rounded-full bg-white/15 mt-3 overflow-hidden">
              <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(revenueReach, 100)}%` }} />
            </div>
            <p className="text-xs text-indigo-200 mt-2">{formatCurrency(s.totalActualRevenue)} de {formatCurrency(s.totalPlannedRevenue)}</p>
          </div>
        </div>
      </header>

      {!hasData && (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center text-slate-500 mb-6">
          <BarChart3 className="mx-auto mb-3 text-indigo-600" />
          Ainda não há eventos ou setores neste período. Crie um projeto em “Eventos” para ver os indicadores aqui.
        </div>
      )}

      {/* KPIs por categoria */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Kpi title="Receitas" value={s.totalRevenueOnly} planned={s.totalRevenuePlanned} kind="revenue" tone="green" icon={<TrendingUp className="text-emerald-600" size={20} />} />
        <Kpi title="Vendas" value={s.totalSalesOnly} planned={s.totalSalesPlanned} kind="revenue" tone="blue" icon={<TrendingUp className="text-sky-600" size={20} />} />
        <Kpi title="Custos" value={s.totalCostsOnly} planned={s.totalCostsPlanned} kind="expense" tone="amber" icon={<TrendingDown className="text-amber-600" size={20} />} />
        <Kpi title="Despesas" value={s.totalExpensesOnly} planned={s.totalExpensesPlanned} kind="expense" tone="rose" icon={<TrendingDown className="text-rose-600" size={20} />} />
      </div>

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 mb-6">
        <Panel className="lg:col-span-3" title="Planejado vs Realizado" icon={<BarChart3 size={20} />}>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                <Legend iconType="circle" />
                <Bar dataKey="Planejado" fill={GREEN_SOFT} radius={[6, 6, 0, 0]} />
                <Bar dataKey="Realizado" fill={GREEN} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-2" title="Gastos por setor" icon={<PieChartIcon size={20} />}>
          {sectors.length === 0 ? (
            <p className="text-sm text-slate-400 py-16 text-center">Sem despesas realizadas no período.</p>
          ) : (
            <div className="h-[300px] relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={sectors} cx="50%" cy="46%" innerRadius={62} outerRadius={88} paddingAngle={3} dataKey="value" stroke="none">
                    {sectors.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => formatCurrency(v)} />
                  <Legend verticalAlign="bottom" height={40} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute left-0 right-0 top-[46%] -translate-y-1/2 text-center pointer-events-none">
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Total</p>
                <p className="text-base font-bold text-slate-800">{formatCurrency(sectorsTotal)}</p>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Maiores gastos */}
        <Panel title="Maiores gastos" icon={<TrendingDown size={20} />}>
          {sectors.length === 0 ? <p className="text-sm text-slate-400">Nada a mostrar ainda.</p> : (
            <ul className="space-y-4">
              {sectors.slice(0, 5).map((d, i) => (
                <li key={d.name}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium text-slate-700 truncate pr-2">{d.name}</span>
                    <span className="font-bold text-slate-900 shrink-0">{formatCurrency(d.value)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct(d.value, sectors[0].value)}%`, background: PALETTE[i % PALETTE.length] }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Atenção: acima do orçado */}
        <Panel title="Atenção: acima do orçado" icon={<TriangleAlert size={20} />}>
          {overBudget.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum evento ou setor passou do orçamento de despesas. 🙌</p>
          ) : (
            <ul className="space-y-3">
              {overBudget.map(e => (
                <li key={e.id}>
                  <button onClick={() => p.onOpenEvent(e.id)} className="w-full text-left p-3 rounded-2xl bg-rose-50/60 hover:bg-rose-50 transition-colors">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-slate-800 truncate pr-2">{e.name}</span>
                      <span className="font-bold text-rose-600 shrink-0">{e.progress.toFixed(0)}%</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{formatCurrency(e.actual)} de {formatCurrency(e.planned)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Próximos eventos */}
        <Panel title="Próximos eventos" icon={<CalendarClock size={20} />}>
          {upcoming.length === 0 ? <p className="text-sm text-slate-500">Sem eventos futuros neste período.</p> : (
            <ul className="space-y-3">
              {upcoming.map(e => (
                <li key={e.id}>
                  <button onClick={() => p.onOpenEvent(e.id)} className="w-full text-left p-3 rounded-2xl hover:bg-indigo-50 transition-colors">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-slate-800 truncate pr-2">{e.name}</span>
                      <span className="text-slate-500 shrink-0">{new Date(e.date).toLocaleDateString('pt-BR')}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(e.progress, 100)}%`, background: e.progress > 100 ? ROSE : execColor }} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Eventos x Setores + comparação com o ano anterior */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Despesas vs ano anterior</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{formatCurrency(s.totalActualExpense)}</p>
          <p className="text-xs text-slate-400 mt-1">Base: {formatCurrency(s.totalLastYearExpense)}</p>
        </div>
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <p className="text-sm text-slate-500">Eventos × Setores (saldo realizado)</p>
          <div className="flex gap-8 mt-1">
            <div><p className="text-xs text-slate-400">Eventos</p><p className="text-xl font-bold text-slate-900">{formatCurrency(s.eventRevenue - s.eventExpense)}</p></div>
            <div><p className="text-xs text-slate-400">Setores</p><p className="text-xl font-bold text-slate-900">{formatCurrency(s.sectorRevenue - s.sectorExpense)}</p></div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
