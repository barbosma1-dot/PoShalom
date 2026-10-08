import React, { useCallback, useEffect, useState } from 'react';
import { Check, Link2, Loader2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { cn } from '../lib/utils';
import type { Mission, Regional, Sector } from '../types';
import WopSyncPanel from './WopSyncPanel';

interface LinkRow {
  id: string; app: string; entity_type: 'regional' | 'mission' | 'sector'; external_id: string;
  external_name: string | null; status: 'approved' | 'suggested' | 'pending' | 'rejected';
  po_id: string | null; suggested_po_id: string | null;
}
interface Props {
  regionals: Regional[]; missions: Mission[]; sectors: Sector[];
  onToast?: (t: { message: string; type: 'success' | 'error' | 'info' }) => void;
}

const APPS: Record<string, string> = { pa: 'PA Shalom', wop: 'Wop Sh', benfeitor: 'Benfeitor da Paz', portal: 'Portal Shalom' };
const TYPES: Record<string, string> = { regional: 'Regional', mission: 'Missão', sector: 'Setor' };
const STATUS: Record<string, string> = { suggested: 'Sugerido', pending: 'Pendente', approved: 'Aprovado', rejected: 'Rejeitado' };

export default function EntityLinksPanel({ regionals, missions, sectors, onToast }: Props) {
  const [rows, setRows] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('po_entity_links')
      .select('id,app,entity_type,external_id,external_name,status,po_id,suggested_po_id')
      .in('entity_type', ['regional', 'mission', 'sector']).order('app').order('entity_type');
    setRows((data as LinkRow[]) ?? []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const missionName = (id: string) => missions.find(m => m.id === id)?.name ?? '';
  const options = (t: string) => t === 'regional' ? regionals.map(r => ({ id: r.id, label: r.name }))
    : t === 'mission' ? missions.map(m => ({ id: m.id, label: m.name }))
    : sectors.map(s => ({ id: s.id, label: `${s.name} — ${missionName((s as any).missionId ?? (s as any).mission_id)}` }));
  const labelOf = (t: string, id: string | null) => id ? (options(t).find(o => o.id === id)?.label ?? id) : '—';

  const review = async (row: LinkRow, action: 'approve' | 'reject') => {
    const poId = choice[row.id] || row.suggested_po_id || row.po_id || null;
    if (action === 'approve' && !poId) { onToast?.({ message: 'Escolha a entidade do PO antes de aprovar.', type: 'error' }); return; }
    setBusy(row.id);
    const { error } = await supabase.rpc('po_review_entity_link', { p_link_id: row.id, p_action: action, p_po_id: action === 'approve' ? poId : null });
    setBusy(null);
    if (error) { onToast?.({ message: 'Não foi possível salvar o vínculo.', type: 'error' }); return; }
    onToast?.({ message: action === 'approve' ? 'Vínculo aprovado.' : 'Vínculo rejeitado.', type: 'success' });
    load();
  };

  const shown = rows.filter(r => showAll || r.status === 'suggested' || r.status === 'pending');

  return (
    <section>
      <WopSyncPanel onToast={onToast} />
      <h3 className="text-2xl font-display font-bold text-slate-900 mb-2 flex items-center gap-2"><Link2 className="text-indigo-600" /> Vínculos com outros apps</h3>
      <p className="text-sm text-slate-500 mb-4">Regional, missão e setor de cada app ligados ao nome oficial do PO. Nada é ligado só pelo nome sem a sua aprovação.</p>
      <label className="flex items-center gap-2 text-sm text-slate-600 mb-4">
        <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} /> Mostrar também aprovados e rejeitados
      </label>
      {loading && <div className="flex items-center gap-2 text-slate-500"><Loader2 className="animate-spin" size={18} /> Carregando…</div>}
      {!loading && shown.length === 0 && <p className="text-slate-500 text-sm">Nenhum vínculo aguardando aprovação.</p>}
      <div className="space-y-3">
        {shown.map(r => (
          <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-xs font-bold px-2 py-1 rounded-lg bg-slate-100">{APPS[r.app] ?? r.app}</span>
              <span className="text-xs font-bold px-2 py-1 rounded-lg bg-slate-100">{TYPES[r.entity_type]}</span>
              <span className={cn('text-xs font-bold px-2 py-1 rounded-lg',
                r.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : r.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>{STATUS[r.status]}</span>
            </div>
            <p className="text-sm"><b>No app:</b> {r.external_name || r.external_id}</p>
            {r.status === 'approved' && <p className="text-sm"><b>No PO:</b> {labelOf(r.entity_type, r.po_id)}</p>}
            {(r.status === 'suggested' || r.status === 'pending') && (
              <div className="mt-2 space-y-2">
                <select className="w-full border border-slate-200 rounded-xl p-2 text-sm"
                  value={choice[r.id] ?? r.suggested_po_id ?? ''} onChange={e => setChoice(c => ({ ...c, [r.id]: e.target.value }))}>
                  <option value="">{r.status === 'suggested' ? 'Sugestão do sistema' : 'Escolha a entidade do PO'}</option>
                  {options(r.entity_type).map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <div className="flex gap-2">
                  <button disabled={busy === r.id} onClick={() => review(r, 'approve')} className="flex items-center gap-1 bg-emerald-600 text-white px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-50"><Check size={16} /> Aprovar</button>
                  <button disabled={busy === r.id} onClick={() => review(r, 'reject')} className="flex items-center gap-1 bg-slate-100 text-slate-700 px-4 py-2 rounded-xl text-sm font-bold disabled:opacity-50"><X size={16} /> Rejeitar</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
