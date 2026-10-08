import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, FlaskConical } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { aiHeaders } from '../lib/aiAuth';

type Toast = { message: string; type: 'success' | 'error' | 'info' };
interface Status {
  cursor: number; has_snapshot: boolean; last_status: string | null; last_error: string | null;
  last_mode: string | null; last_ok_at: string | null; last_run_at: string | null; mapeadas: number;
}

// T5b: usuários, nível e área vindos do Wop (hub). Só o administrador vê esta tela (ela fica na aba de vínculos).
export default function WopSyncPanel({ onToast }: { onToast?: (t: Toast) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [sim, setSim] = useState<any>(null);

  const loadStatus = useCallback(async () => {
    const { data } = await supabase.rpc('po_wop_sync_status');
    setStatus((data as Status) ?? null);
  }, []);
  useEffect(() => { loadStatus(); }, [loadStatus]);

  const call = async (kind: 'dry' | 'normal' | 'full') => {
    if (kind === 'full' && !window.confirm('Ressincronizar tudo a partir do Wop? Os níveis e escopos de quem tem perfil no PO serão refeitos pelo Wop.')) return;
    setBusy(kind);
    try {
      const qs = kind === 'dry' ? '?dry=1' : kind === 'full' ? '?full=1' : '?force=1';
      const res = await fetch('/api/integrations/wop-sync' + qs, { method: 'POST', headers: await aiHeaders() });
      const body: any = await res.json().catch(() => ({}));
      if (!res.ok) { onToast?.({ message: body?.error || 'Não foi possível sincronizar com o Wop.', type: 'error' }); return; }
      if (kind === 'dry') { setSim(body); onToast?.({ message: 'Simulação pronta. Nada foi gravado.', type: 'info' }); return; }
      if (body.skipped === 'fonte_nao_wop') { onToast?.({ message: 'A fonte ainda não foi virada para o Wop (PO_USERS_SOURCE).', type: 'info' }); return; }
      if (body.skipped) { onToast?.({ message: 'Já sincronizou há pouco. Tente de novo em instantes.', type: 'info' }); return; }
      setSim(null);
      onToast?.({ message: body.ok ? `Sincronizado: ${body.users_changed ?? 0} usuário(s) atualizado(s).` : 'Sincronizado com avisos. Veja o status.', type: body.ok ? 'success' : 'info' });
      if (body.me_changed) window.location.reload();
    } finally {
      setBusy(null);
      loadStatus();
    }
  };

  const fmt = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR') : '—');

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 mb-6">
      <h3 className="text-lg font-display font-bold text-slate-900 mb-1">Usuários e níveis vindos do Wop</h3>
      <p className="text-sm text-slate-500 mb-3">O Wop passa a ser o dono do nível, da regional, da missão e da área. O PO só atualiza quem já tem perfil aqui. Admin do PO nunca é alterado.</p>
      {status && (
        <p className="text-xs text-slate-500 mb-3">
          Último resultado: <b>{status.last_status ?? '—'}</b> ({status.last_mode ?? '—'}) · última vez ok: {fmt(status.last_ok_at)} · funções ligadas: {status.mapeadas}
          {status.last_error ? <> · erro: {status.last_error}</> : null}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={!!busy} onClick={() => call('dry')} className="flex items-center gap-2 bg-slate-100 text-slate-800 px-4 py-2 rounded-xl text-sm font-bold">
          {busy === 'dry' ? <Loader2 className="animate-spin" size={16} /> : <FlaskConical size={16} />} Simular (Wop)
        </button>
        <button disabled={!!busy} onClick={() => call('normal')} className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm font-bold">
          {busy === 'normal' ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />} Sincronizar agora
        </button>
        <button disabled={!!busy} onClick={() => call('full')} className="flex items-center gap-2 bg-slate-100 text-slate-800 px-4 py-2 rounded-xl text-sm font-bold">
          {busy === 'full' ? <Loader2 className="animate-spin" size={16} /> : <RefreshCw size={16} />} Ressincronizar tudo
        </button>
      </div>
      {sim && (
        <div className="mt-4 text-sm bg-slate-50 rounded-xl p-3 space-y-1">
          <p className="font-bold">Simulação (nada foi gravado)</p>
          <p>Usuários no Wop: {sim.vistos} · mudariam: {sim.mudaram} · promovidos: {sim.promovidos} · rebaixados: {sim.rebaixados}</p>
          <p>Sem vínculo da regional/missão (virariam user): {sim.rebaixados_sem_vinculo} · sem perfil no PO: {sim.sem_perfil} · admin protegido: {sim.admin_protegido}</p>
          <p>Ausentes do Wop (não perdem acesso): {sim.ausentes} · inválidos: {sim.invalidos} · erros: {sim.errors}</p>
          {Array.isArray(sim.lista) && sim.lista.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-slate-600">
              {sim.lista.map((l: any, i: number) => <li key={i}>{l.email}: {l.de} → {l.para}</li>)}
            </ul>
          )}
          {Array.isArray(sim.sem_vinculo) && sim.sem_vinculo.length > 0 && (
            <p className="text-xs text-amber-700">Sem vínculo: {sim.sem_vinculo.join(', ')}</p>
          )}
        </div>
      )}
    </section>
  );
}
