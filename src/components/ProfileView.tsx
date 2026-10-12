import React, { useEffect, useState } from 'react';
import { Building2, Camera, Loader2, Mail, Save, Shield, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../AuthContext';
import { supabase } from '../lib/supabase';
import { getGoogleData } from '../googleProfile';

type Feedback = { type: 'success' | 'error'; message: string } | null;

const roleLabels: Record<string, string> = {
  admin: 'Administrador Global',
  regional_coordinator: 'Coordenador Regional',
  mission_coordinator: 'Coordenador de Missão',
  sector_coordinator: 'Coordenador de Setor',
  user: 'Usuário',
};

export default function ProfileView() {
  const { user, profile } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL ?? '');
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? '');
    setPhotoURL(profile?.photoURL ?? '');
  }, [profile?.displayName, profile?.photoURL]);

  const google = getGoogleData(user);
  const handleUseGoogle = async () => {
    if (!user || !profile) return;
    setIsSaving(true);
    setFeedback(null);
    const patch: Record<string, string> = {};
    if (google.name) patch.display_name = google.name;
    if (google.photo) patch.photo_url = google.photo;
    const { error } = await supabase.from('profiles').update(patch).eq('id', user.id);
    setIsSaving(false);
    if (error) {
      setFeedback({ type: 'error', message: 'Não foi possível usar os dados do Google agora.' });
      return;
    }
    if (google.name) setDisplayName(google.name);
    if (google.photo) setPhotoURL(google.photo);
    setFeedback({ type: 'success', message: 'Nome e foto atualizados com os da sua conta Google.' });
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !profile) return;

    setIsSaving(true);
    setFeedback(null);

    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim() || null,
        photo_url: photoURL.trim() || null,
      })
      .eq('id', user.id);

    setIsSaving(false);

    if (error) {
      setFeedback({ type: 'error', message: 'Não foi possível salvar seu perfil agora.' });
      return;
    }

    setFeedback({ type: 'success', message: 'Perfil atualizado com sucesso.' });
  };

  return (
    <div className="mx-auto max-w-2xl pb-12">
      <header className="mb-10">
        <h2 className="mb-2 text-4xl font-display font-bold text-slate-900">Meu Perfil</h2>
        <p className="text-slate-500">Gerencie suas informações pessoais.</p>
      </header>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
      >
        <form onSubmit={handleSave} className="space-y-8 p-8">
          <div className="mb-4 flex flex-col items-center gap-4">
            <div className="relative group">
              <div className="h-32 w-32 overflow-hidden rounded-full border-4 border-white bg-slate-100 shadow-lg">
                {photoURL ? (
                  <img src={photoURL} alt="Foto do perfil" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <User size={48} />
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowPhotoInput((value) => !value)}
                className="absolute bottom-0 right-0 rounded-full bg-indigo-600 p-2 text-white shadow-lg transition-colors hover:bg-indigo-700"
                aria-label="Alterar foto"
              >
                <Camera size={18} />
              </button>
            </div>

            {showPhotoInput && (
              <div className="w-full max-w-sm">
                <label className="mb-1 ml-1 block text-[10px] font-bold uppercase text-slate-400">URL da foto de perfil</label>
                <input
                  type="url"
                  value={photoURL}
                  onChange={(event) => setPhotoURL(event.target.value)}
                  placeholder="https://exemplo.com/foto.jpg"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500"><User size={14} /> Nome completo</label>
              <input
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                className="w-full rounded-2xl bg-slate-50 px-4 py-3 outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Seu nome"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500"><Mail size={14} /> E-mail</label>
              <input type="email" value={profile?.email ?? ''} disabled className="w-full cursor-not-allowed rounded-2xl bg-slate-100 px-4 py-3 text-slate-500 outline-none" />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500"><Building2 size={14} /> Papel no sistema</label>
              <div className="rounded-2xl bg-slate-100 px-4 py-3 font-medium text-slate-600">{roleLabels[profile?.role ?? 'user'] ?? 'Usuário'}</div>
            </div>
          </div>

          {google.hasGoogle && (google.name || google.photo) && (
            <button
              type="button"
              onClick={handleUseGoogle}
              disabled={isSaving}
              className="sh-btn sh-btn-secondary sh-btn-block"
            >
              Usar nome e foto da minha conta Google
            </button>
          )}

          {feedback && (
            <div className={`rounded-2xl px-4 py-3 text-sm ${feedback.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`} role="status">
              {feedback.message}
            </div>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-4 font-bold text-white shadow-lg shadow-indigo-200 transition-all hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
            Salvar alterações
          </button>
        </form>
      </motion.div>
    </div>
  );
}
