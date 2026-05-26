import React, { useMemo, useState } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Legend 
} from 'recharts';
import { Event, Sector } from '../types';
import { formatCurrency } from '../lib/utils';

interface ComparisonViewProps {
  events: Event[];
  sectors: string[];
}

export default function ComparisonView({ events, sectors }: ComparisonViewProps) {
  const allYears = useMemo(() => {
    const years = new Set<number>();
    events.forEach(e => years.add(e.year));
    return Array.from(years).sort();
  }, [events]);

  const [selectedSectors, setSelectedSectors] = useState<string[]>(sectors.slice(0, 3));
  const [selectedEventNames, setSelectedEventNames] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<number[]>(allYears);

  const uniqueEventNames = useMemo(() => {
    return Array.from(new Set(events.map(e => e.name)));
  }, [events]);

  const yearData = useMemo(() => {
    return selectedYears.sort().map(year => {
      const yearEvents = events.filter(e => e.year === year);
      const data: any = { year };
      
      yearEvents.forEach(event => {
        const revenue = event.items.filter(i => i.type === 'revenue').reduce((sum, i) => sum + i.actualAmount, 0);
        const expense = event.items.filter(i => i.type === 'expense').reduce((sum, i) => sum + i.actualAmount, 0);
        data[`${event.name}_Receita`] = revenue;
        data[`${event.name}_Despesa`] = expense;
      });

      return data;
    });
  }, [events, selectedYears]);

  const sectorYearData = useMemo(() => {
    return selectedYears.sort().map(year => {
      const yearEvents = events.filter(e => e.year === year);
      const data: any = { year };
      
      sectors.forEach(sector => {
        const rev = yearEvents.reduce((sum, event) => 
          sum + event.items.filter(i => i.sector === sector && i.type === 'revenue').reduce((s, i) => s + i.actualAmount, 0)
        , 0);
        const exp = yearEvents.reduce((sum, event) => 
          sum + event.items.filter(i => i.sector === sector && i.type === 'expense').reduce((s, i) => s + i.actualAmount, 0)
        , 0);
        data[`${sector}_Receita`] = rev;
        data[`${sector}_Despesa`] = exp;
      });

      return data;
    });
  }, [events, sectors, selectedYears]);

  return (
    <div className="space-y-10">
      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <h3 className="text-xl font-display font-bold">Filtros de Comparação</h3>
          <div className="flex flex-wrap gap-2">
            <p className="text-xs font-bold text-slate-400 uppercase w-full md:w-auto self-center">Anos:</p>
            {allYears.map(year => (
              <button
                key={year}
                onClick={() => setSelectedYears(prev => 
                  prev.includes(year) ? prev.filter(y => y !== year) : [...prev, year]
                )}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                  selectedYears.includes(year) 
                  ? "bg-indigo-600 text-white" 
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                {year}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-8">
          <h3 className="text-xl font-display font-bold mb-6">Comparativo de Eventos por Ano</h3>
          <div className="flex flex-wrap gap-2 mb-6">
            {uniqueEventNames.map(name => (
              <button
                key={name}
                onClick={() => setSelectedEventNames(prev => 
                  prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
                )}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                  selectedEventNames.includes(name) 
                  ? "bg-indigo-600 text-white" 
                  : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="year" axisLine={false} tickLine={false} />
                <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `R$ ${value/1000}k`} />
                <Tooltip formatter={(value: number) => formatCurrency(value)} />
                <Legend />
                {selectedEventNames.map((name, idx) => (
                  <React.Fragment key={`${name}-${idx}`}>
                    <Bar dataKey={`${name}_Receita`} name={`${name} (Rec)`} fill={`hsl(${idx * 137.5}, 70%, 50%)`} radius={[4, 4, 0, 0]} />
                    <Bar dataKey={`${name}_Despesa`} name={`${name} (Des)` } fill={`hsl(${idx * 137.5}, 70%, 30%)`} radius={[4, 4, 0, 0]} />
                  </React.Fragment>
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
        <h3 className="text-xl font-display font-bold mb-6">Comparativo de Setores por Ano</h3>
        <div className="flex flex-wrap gap-2 mb-6">
          {sectors.map(sector => (
            <button
              key={sector}
              onClick={() => setSelectedSectors(prev => 
                prev.includes(sector) ? prev.filter(s => s !== sector) : [...prev, sector]
              )}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                selectedSectors.includes(sector) 
                ? "bg-indigo-600 text-white" 
                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
              }`}
            >
              {sector}
            </button>
          ))}
        </div>
        <div className="h-[400px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={sectorYearData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="year" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `R$ ${value/1000}k`} />
              <Tooltip formatter={(value: number) => formatCurrency(value)} />
              <Legend />
              {selectedSectors.map((sector, idx) => (
                <React.Fragment key={`${sector}-${idx}`}>
                  <Bar dataKey={`${sector}_Receita`} name={`${sector} (Rec)`} fill={`hsl(${idx * 60}, 70%, 50%)`} radius={[4, 4, 0, 0]} />
                  <Bar dataKey={`${sector}_Despesa`} name={`${sector} (Des)`} fill={`hsl(${idx * 60}, 70%, 30%)`} radius={[4, 4, 0, 0]} />
                </React.Fragment>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
