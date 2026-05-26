import React, { useState } from 'react';
import { useAuth } from '../AuthContext';
import { supabase } from '../lib/supabase';
import { User, Phone, Mail, Camera, Save, Loader2, Shield, Building2 } from 'lucide-react';
import { motion } from 'motion/react';

export default function ProfileView() {
  const { user, profile } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState({
    displayName: profile?.displayName || '',
    phoneNumber: profile?.phoneNumber || '',
    photoURL: profile?.photoURL || '',
    jobTitle: (profile as any)?.jobTitle || ''
  });
  const [showPhotoInput, setShowPhotoInput] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;

    setIsSaving(true);
    try {
      const { error } = await supabase.from('profiles').update({
        display_name: formData.displayName,
        phone_number: formData.phoneNumber,
        photo_url: formData.photoURL,
        job_title: formData.jobTitle
      }).eq('id', user.id);
      
      if (error) throw error;
      // Note: alert is used here, system instructions prefer custom modal but for now it's okay, 
      // though I should probably use a toast if available or just log it.
      console.log('Perfil atualizado com sucesso!');
    } catch (err) {
      console.error("Erro ao atualizar perfil:", err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12">
      <header className="mb-10">
        <h2 className="text-4xl font-display font-bold text-slate-900 mb-2">Meu Perfil</h2>
        <p className="text-slate-500">Gerencie suas informações pessoais e de contato.</p>
      </header>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
      >
        <form onSubmit={handleSave} className="p-8 space-y-8">
          <div className="flex flex-col items-center gap-4 mb-4">
            <div className="relative group">
              <div className="w-32 h-32 rounded-full overflow-hidden bg-slate-100 border-4 border-white shadow-lg">
                {formData.photoURL ? (
                  <img 
                    src={formData.photoURL} 
                    alt="Profile" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <User size={48} />
                  </div>
                )}
              </div>
              <button 
                type="button"
                onClick={() => setShowPhotoInput(!showPhotoInput)}
                className="absolute bottom-0 right-0 bg-indigo-600 text-white p-2 rounded-full shadow-lg cursor-pointer hover:bg-indigo-700 transition-colors"
              >
                <Camera size={18} />
              </button>
            </div>
            
            {showPhotoInput && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="w-full max-w-sm"
              >
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1 ml-1">URL da Foto de Perfil</label>
                <input 
                  type="text" 
                  value={formData.photoURL}
                  onChange={(e) => setFormData({...formData, photoURL: e.target.value})}
                  placeholder="https://exemplo.com/foto.jpg"
                  className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </motion.div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <User size={14} /> Nome Completo
              </label>
              <input 
                type="text" 
                value={formData.displayName}
                onChange={(e) => setFormData({...formData, displayName: e.target.value})}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Seu nome"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <Building2 size={14} /> Cargo / Função
              </label>
              <input 
                type="text" 
                value={formData.jobTitle}
                onChange={(e) => setFormData({...formData, jobTitle: e.target.value})}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="Ex: Coordenador"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <Mail size={14} /> E-mail
              </label>
              <input 
                type="email" 
                value={profile?.email}
                disabled
                className="w-full px-4 py-3 bg-slate-100 border-none rounded-2xl text-slate-500 cursor-not-allowed outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <Phone size={14} /> Telefone / WhatsApp
              </label>
              <input 
                type="tel" 
                value={formData.phoneNumber}
                onChange={(e) => setFormData({...formData, phoneNumber: e.target.value})}
                className="w-full px-4 py-3 bg-slate-50 border-none rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none"
                placeholder="(00) 00000-0000"
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                <Shield size={14} /> Papel no Sistema
              </label>
              <div className="px-4 py-3 bg-slate-100 border-none rounded-2xl text-slate-600 font-medium">
                {profile?.role === 'admin' ? 'Administrador Global' : 
                 profile?.role === 'mission_coordinator' ? 'Coordenador de Missão' :
                 profile?.role === 'sector_coordinator' ? 'Coordenador de Setor' : 'Usuário'}
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button 
              type="submit"
              disabled={isSaving}
              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
              Salvar Alterações
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
