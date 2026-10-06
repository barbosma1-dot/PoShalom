import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Sector, UserProfile, Mission, UserRole, Regional, AccessCode } from '../types';
import { useAuth } from '../AuthContext';
import { cn } from '../lib/utils';
import { Plus, Trash2, Users, Shield, X, Check, Globe, LayoutGrid, Map, Key, Edit2, Save, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import EntityLinksPanel from './EntityLinksPanel';

interface AdminPanelProps {
  onToast?: (toast: { message: string, type: 'success' | 'error' | 'info' }) => void;
}

export default function AdminPanel({ onToast }: AdminPanelProps) {
  const { isAdmin, isSuperAdmin, user: authUser, profile } = useAuth();
  const [regionals, setRegionals] = useState<Regional[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [codes, setCodes] = useState<AccessCode[]>([]);
  
  const [activeTab, setActiveTab] = useState<'structure' | 'users' | 'codes' | 'links'>('structure');
  
  const [newRegionalName, setNewRegionalName] = useState('');
  const [newSectorName, setNewSectorName] = useState('');
  const [newMissionName, setNewMissionName] = useState('');
  const [selectedRegionalId, setSelectedRegionalId] = useState<string>('');
  const [selectedMissionId, setSelectedMissionId] = useState<string>('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [editingSector, setEditingSector] = useState<Sector | null>(null);
  const [isSubmittingRegional, setIsSubmittingRegional] = useState(false);
  const [isSubmittingMission, setIsSubmittingMission] = useState(false);
  const [isSubmittingSector, setIsSubmittingSector] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState<string | null>(null);

  // New Code States
  const [newCode, setNewCode] = useState('');
  const [newCodeType, setNewCodeType] = useState<'regional' | 'mission' | 'sector'>('sector');
  const [newCodeTargetId, setNewCodeTargetId] = useState('');
  const [newCodeLimit, setNewCodeLimit] = useState(1);

  const isCoordinator = profile?.role === 'regional_coordinator' || profile?.role === 'mission_coordinator' || profile?.role === 'sector_coordinator';

  useEffect(() => {
    if (!isAdmin && !isSuperAdmin && !isCoordinator) return;

    const fetchAllData = async () => {
      // Regionals
      let { data: regData } = await supabase.from('regionals').select('*');
      if (regData) {
        if (!isAdmin && !isSuperAdmin) {
          if (profile?.role === 'regional_coordinator' || profile?.role === 'mission_coordinator' || profile?.role === 'sector_coordinator') {
            if (profile?.regionalId) regData = regData.filter(r => r.id === profile?.regionalId);
          }
        }
        setRegionals(regData);
      }

      // Missions
      let missionsQuery = supabase.from('missions').select('*');
      if (!isAdmin && !isSuperAdmin) {
        if (profile?.role === 'regional_coordinator') missionsQuery = missionsQuery.eq('regional_id', profile?.regionalId);
        if (profile?.role === 'mission_coordinator' || profile?.role === 'sector_coordinator') {
          if (profile?.missionId) missionsQuery = missionsQuery.eq('id', profile?.missionId);
        }
      }
      const { data: missData } = await missionsQuery;
      if (missData) setMissions(missData.map(m => ({ id: m.id, regionalId: m.regional_id, name: m.name })));

      // Sectors
      let sectorsQuery = supabase.from('sectors').select('*');
      if (!isAdmin && !isSuperAdmin) {
        if (profile?.role === 'mission_coordinator') sectorsQuery = sectorsQuery.eq('mission_id', profile?.missionId);
        if (profile?.role === 'sector_coordinator') {
          // If sector_coordinator, we only show their specific sectors
          const allowed = profile?.allowedSectors || [];
          if (allowed.length > 0) {
            sectorsQuery = sectorsQuery.in('id', allowed);
          } else {
            // No sectors allowed, force empty result
            sectorsQuery = sectorsQuery.eq('id', '00000000-0000-0000-0000-000000000000');
          }
        }
      }
      const { data: secData } = await sectorsQuery;
      if (secData) {
        let mappedSectors = secData.map(s => ({ id: s.id, missionId: s.mission_id, name: s.name, description: s.description } as Sector));
        if (profile?.role === 'regional_coordinator' && !isAdmin && !isSuperAdmin) {
          const myMissions = (missData || []).filter(m => m.regional_id === profile?.regionalId).map(m => m.id);
          mappedSectors = mappedSectors.filter(s => myMissions.includes(s.missionId));
        }
        setSectors(mappedSectors);
      }

      // Users/Profiles
      let usersQuery = supabase.from('profiles').select('*');
      if (!isAdmin && !isSuperAdmin) {
        if (profile?.role === 'regional_coordinator') usersQuery = usersQuery.eq('regional_id', profile?.regionalId);
        if (profile?.role === 'mission_coordinator') usersQuery = usersQuery.eq('mission_id', profile?.missionId);
      }
      const { data: profData } = await usersQuery;
      if (profData) {
        setUsers(profData.map(p => ({
          uid: p.id,
          email: p.email,
          displayName: p.display_name,
          photoURL: p.photo_url,
          role: p.role as UserRole,
          regionalId: p.regional_id,
          missionId: p.mission_id,
          allowedSectors: p.allowed_sectors || [],
          area: p.area ?? null
        } as UserProfile)));
      }

      // Access Codes
      const { data: codeData } = await supabase.from('access_codes').select('*');
      if (codeData) {
        let filteredCodes = codeData.map(c => ({
          id: c.id,
          type: c.type,
          targetId: c.target_id,
          usageLimit: c.usage_limit,
          usedCount: c.used_count,
          createdBy: c.created_by,
          createdAt: c.created_at
        } as AccessCode));
        
        if (profile?.role === 'regional_coordinator') {
          const myMissions = (missData || []).filter(m => m.regional_id === profile?.regionalId).map(m => m.id);
          const mySectors = secData?.filter(s => myMissions.includes(s.mission_id)).map(s => s.id) || [];
          filteredCodes = filteredCodes.filter(c => 
            (c.type === 'regional' && c.targetId === profile?.regionalId) ||
            (c.type === 'mission' && myMissions.includes(c.targetId)) ||
            (c.type === 'sector' && mySectors.includes(c.targetId))
          );
        } else if (profile?.role === 'mission_coordinator') {
          const mySectors = secData?.filter(s => s.mission_id === profile?.missionId).map(s => s.id) || [];
          filteredCodes = filteredCodes.filter(c => 
            (c.type === 'mission' && c.targetId === profile?.missionId) ||
            (c.type === 'sector' && mySectors.includes(c.targetId))
          );
        }
        setCodes(filteredCodes);
      }
    };

    fetchAllData();

    // subscriptions
    const channel = supabase.channel('admin-updates').on('postgres_changes', { event: '*', schema: 'public' }, fetchAllData).subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [isAdmin, isSuperAdmin, isCoordinator, profile]);

  const generateAccessCode = () => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newCodeTargetId) return;

    // Hierarchy Check
    if (!isAdmin && !isSuperAdmin) {
      if (profile?.role === 'regional_coordinator') {
        if (newCodeType === 'regional' && newCodeTargetId !== profile.regionalId) {
          onToast?.({ message: 'Você só pode criar códigos para a sua regional.', type: 'error' });
          return;
        }
        if (newCodeType === 'mission') {
          const mission = missions.find(m => m.id === newCodeTargetId);
          if (mission?.regionalId !== profile.regionalId) {
            onToast?.({ message: 'Você só pode criar códigos para missões da sua regional.', type: 'error' });
            return;
          }
        }
        if (newCodeType === 'sector') {
          const sector = sectors.find(s => s.id === newCodeTargetId);
          const mission = missions.find(m => m.id === sector?.missionId);
          if (mission?.regionalId !== profile.regionalId) {
            onToast?.({ message: 'Você só pode criar códigos para setores da sua regional.', type: 'error' });
            return;
          }
        }
      } else if (profile?.role === 'mission_coordinator') {
        if (newCodeType === 'regional' || (newCodeType === 'mission' && newCodeTargetId !== profile.missionId)) {
          onToast?.({ message: 'Sem permissão para este tipo de código.', type: 'error' });
          return;
        }
        if (newCodeType === 'sector') {
          const sector = sectors.find(s => s.id === newCodeTargetId);
          if (sector?.missionId !== profile.missionId) {
            onToast?.({ message: 'Você só pode criar códigos para setores da sua missão.', type: 'error' });
            return;
          }
        }
      } else {
        onToast?.({ message: 'Sem permissão para criar códigos.', type: 'error' });
        return;
      }
    }

    try {
      const { error } = await supabase.from('access_codes').insert({
        id: newCode.toUpperCase(),
        type: newCodeType,
        target_id: newCodeTargetId,
        usage_limit: newCodeLimit,
        used_count: 0,
        created_by: authUser?.email || '',
        created_at: new Date().toISOString()
      });
      if (error) throw error;
      setNewCode('');
      setNewCodeLimit(1);
      onToast?.({ message: 'Código de acesso criado com sucesso!', type: 'success' });
      // Manual refresh
      const { data: codeData } = await supabase.from('access_codes').select('*');
      if (codeData) {
        let filteredCodes = codeData.map(c => ({
          id: c.id,
          type: c.type,
          targetId: c.target_id,
          usageLimit: c.usage_limit,
          used_count: c.used_count,
          createdBy: c.created_by,
          createdAt: c.created_at
        } as any));
        setCodes(filteredCodes);
      }
    } catch (err: any) {
      console.error("Erro ao criar código:", err);
      onToast?.({ message: `Erro ao criar código: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteCode = async (id: string) => {
    if (!confirm('Excluir este código de acesso?')) return;
    try { 
      const { error } = await supabase.from('access_codes').delete().eq('id', id);
      if (error) throw error;
      onToast?.({ message: 'Código de acesso excluído', type: 'success' });
      // Manual refresh
      const { data: codeData } = await supabase.from('access_codes').select('*');
      if (codeData) {
        let filteredCodes = codeData.map(c => ({
          id: c.id,
          type: c.type,
          targetId: c.target_id,
          usageLimit: c.usage_limit,
          used_count: c.used_count,
          createdBy: c.created_by,
          createdAt: c.created_at
        } as any));
        setCodes(filteredCodes);
      }
    } catch (err: any) { 
      console.error("Erro ao excluir código:", err);
      onToast?.({ message: `Erro ao excluir código: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleUpdateCodeLimit = async (id: string, newLimit: number) => {
    try {
      const { error } = await supabase.from('access_codes').update({ usage_limit: newLimit }).eq('id', id);
      if (error) throw error;
      onToast?.({ message: 'Limite atualizado', type: 'success' });
      // Manual refresh
      const { data: codeData } = await supabase.from('access_codes').select('*');
      if (codeData) {
        let filteredCodes = codeData.map(c => ({
          id: c.id,
          type: c.type,
          targetId: c.target_id,
          usageLimit: c.usage_limit,
          used_count: c.used_count,
          createdBy: c.created_by,
          createdAt: c.created_at
        } as any));
        setCodes(filteredCodes);
      }
    } catch (err: any) { 
      console.error("Erro ao atualizar limite:", err);
      onToast?.({ message: `Erro ao atualizar limite: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleCreateRegional = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRegionalName.trim() || isSubmittingRegional) return;

    setIsSubmittingRegional(true);
    try {
      const { data, error } = await supabase.from('regionals').insert({
        name: newRegionalName
      }).select();
      if (error) throw error;
      setNewRegionalName('');
      onToast?.({ message: 'Regional criada com sucesso!', type: 'success' });
      // Manual refresh
      let { data: regData } = await supabase.from('regionals').select('*');
      if (regData) setRegionals(regData);
    } catch (err: any) {
      console.error("Erro ao criar regional:", err);
      onToast?.({ message: `Erro ao criar regional: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    } finally {
      setIsSubmittingRegional(false);
    }
  };

  const handleCreateMission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMissionName.trim() || !selectedRegionalId || isSubmittingMission) return;

    // Hierarchy Check
    if (!isAdmin && !isSuperAdmin) {
      if (profile?.role === 'regional_coordinator') {
        if (selectedRegionalId !== profile.regionalId) {
          onToast?.({ message: 'Você só pode criar missões na sua própria regional.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Sem permissão para criar missões.', type: 'error' });
        return;
      }
    }

    setIsSubmittingMission(true);
    try {
      const { data, error } = await supabase.from('missions').insert({
        regional_id: selectedRegionalId,
        name: newMissionName
      }).select();
      if (error) throw error;
      setNewMissionName('');
      onToast?.({ message: 'Missão criada com sucesso!', type: 'success' });
      // Manual refresh
      let { data: missData } = await supabase.from('missions').select('*');
      if (missData) setMissions(missData.map(m => ({ id: m.id, regionalId: m.regional_id, name: m.name })));
    } catch (err: any) {
      console.error("Erro ao criar missão:", err);
      onToast?.({ message: `Erro ao criar missão: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    } finally {
      setIsSubmittingMission(false);
    }
  };

  const handleCreateSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSectorName.trim() || !selectedMissionId || isSubmittingSector) return;

    // Hierarchy Check
    if (!isAdmin && !isSuperAdmin) {
      const mission = missions.find(m => m.id === selectedMissionId);
      if (profile?.role === 'regional_coordinator') {
        if (mission?.regionalId !== profile.regionalId) {
          onToast?.({ message: 'Você só pode criar setores em missões da sua regional.', type: 'error' });
          return;
        }
      } else if (profile?.role === 'mission_coordinator') {
        if (selectedMissionId !== profile.missionId) {
          onToast?.({ message: 'Você só pode criar setores na sua própria missão.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Sem permissão para criar setores.', type: 'error' });
        return;
      }
    }

    setIsSubmittingSector(true);
    try {
      const { data, error } = await supabase.from('sectors').insert({
        mission_id: selectedMissionId,
        name: newSectorName,
        description: ''
      }).select();
      if (error) throw error;
      setNewSectorName('');
      onToast?.({ message: 'Setor criado com sucesso!', type: 'success' });
      // Manual refresh
      let { data: secData } = await supabase.from('sectors').select('*');
      if (secData) setSectors(secData.map(s => ({ id: s.id, missionId: s.mission_id, name: s.name, description: s.description } as Sector)));
    } catch (err: any) {
      console.error("Erro ao criar setor:", err);
      onToast?.({ message: `Erro ao criar setor: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    } finally {
      setIsSubmittingSector(false);
    }
  };

  const handleUpdateSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSector) return;

    try {
      const { error } = await supabase.from('sectors').update({
        name: editingSector.name,
        mission_id: editingSector.missionId,
        description: editingSector.description || ''
      }).eq('id', editingSector.id);
      if (error) throw error;
      setEditingSector(null);
      onToast?.({ message: 'Setor atualizado com sucesso!', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao atualizar setor:", err);
      onToast?.({ message: `Erro ao atualizar setor: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteUser = async (targetUser: UserProfile) => {
    if (targetUser.role === 'admin' && !isSuperAdmin) {
      onToast?.({ message: 'Apenas super-administradores podem excluir administradores.', type: 'error' });
      return;
    }

    if (!confirm(`Tem certeza que deseja excluir o usuário ${targetUser.email}? Esta ação removerá o perfil do sistema.`)) return;

    setIsDeletingUser(targetUser.uid);
    try {
      // Nota: Estamos deletando da tabela 'profiles'. 
      // Se houver RLS configurado, apenas admins podem fazer isso.
      const { error } = await supabase.from('profiles').delete().eq('id', targetUser.uid);
      
      if (error) throw error;
      
      setUsers(users.filter(u => u.uid !== targetUser.uid));
      onToast?.({ message: 'Usuário excluído com sucesso!', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao excluir usuário:", err);
      onToast?.({ message: `Erro ao excluir usuário: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    } finally {
      setIsDeletingUser(null);
    }
  };

  const handleUpdateUserRole = async (targetUser: UserProfile, role: UserRole, targetId?: string) => {
    // Hierarchical Permission Check
    if (!isAdmin && !isSuperAdmin) {
      if (profile?.role === 'regional_coordinator') {
        if (role === 'admin' || role === 'regional_coordinator') {
          onToast?.({ message: 'Você não pode atribuir este papel.', type: 'error' });
          return;
        }
        if (targetUser.regionalId !== profile.regionalId && targetUser.role !== 'user') {
          // If the user already has a regional and it's different, can't touch
          // Unless they are a fresh user without regional assignment
        }
      } else if (profile?.role === 'mission_coordinator') {
        if (role === 'admin' || role === 'regional_coordinator' || role === 'mission_coordinator') {
          onToast?.({ message: 'Você não pode atribuir este papel.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Apenas administradores podem alterar papéis.', type: 'error' });
        return;
      }
    }

    const updates: any = { role };
    if (role === 'regional_coordinator') updates.regional_id = targetId;
    if (role === 'mission_coordinator') updates.mission_id = targetId;
    // Also update regional_id if mission is selected to keep hierarchy
    if (role === 'mission_coordinator' && targetId) {
      const mission = missions.find(m => m.id === targetId);
      if (mission) updates.regional_id = mission.regionalId;
    }

    try {
      const { error } = await supabase.from('profiles').update(updates).eq('id', targetUser.uid);
      if (error) throw error;
      if (selectedUser?.uid === targetUser.uid) {
        setSelectedUser({ ...targetUser, ...updates } as UserProfile);
      }
      onToast?.({ message: 'Papel do usuário atualizado', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao atualizar papel do usuário:", err);
      onToast?.({ message: `Erro ao atualizar papel: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteRegional = async (id: string) => {
    if (!confirm('Excluir regional? Missões vinculadas perderão a conexão.')) return;
    try { 
      const { error } = await supabase.from('regionals').delete().eq('id', id); 
      if (error) throw error;
      onToast?.({ message: 'Regional excluída', type: 'success' });
    } catch (err: any) { 
      console.error(err); 
      onToast?.({ message: `Erro ao excluir regional: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteMission = async (id: string) => {
    if (!confirm('Excluir missão? Setores vinculados perderão a conexão.')) return;

    // Hierarchy Check
    if (!isAdmin && !isSuperAdmin) {
      if (profile?.role === 'regional_coordinator') {
        const mission = missions.find(m => m.id === id);
        if (mission?.regionalId !== profile.regionalId) {
          onToast?.({ message: 'Você só pode excluir missões da sua regional.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Sem permissão para excluir missões.', type: 'error' });
        return;
      }
    }

    try { 
      const { error } = await supabase.from('missions').delete().eq('id', id); 
      if (error) throw error;
      onToast?.({ message: 'Missão excluída', type: 'success' });
    } catch (err: any) { 
      console.error(err); 
      onToast?.({ message: `Erro ao excluir missão: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteSector = async (id: string) => {
    if (!confirm('Excluir setor? Todos os dados vinculados serão perdidos.')) return;

    // Hierarchy Check
    if (!isAdmin && !isSuperAdmin) {
      const sector = sectors.find(s => s.id === id);
      const mission = missions.find(m => m.id === sector?.missionId);
      if (profile?.role === 'regional_coordinator') {
        if (mission?.regionalId !== profile.regionalId) {
          onToast?.({ message: 'Você só pode excluir setores da sua regional.', type: 'error' });
          return;
        }
      } else if (profile?.role === 'mission_coordinator') {
        if (sector?.missionId !== profile.missionId) {
          onToast?.({ message: 'Você só pode excluir setores da sua missão.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Sem permissão para excluir setores.', type: 'error' });
        return;
      }
    }

    try { 
      const { error } = await supabase.from('sectors').delete().eq('id', id); 
      if (error) throw error;
      onToast?.({ message: 'Setor excluído', type: 'success' });
    } catch (err: any) { 
      console.error(err); 
      onToast?.({ message: `Erro ao excluir setor: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const toggleSectorAccess = async (targetUser: UserProfile, sectorId: string) => {
    // Hierarchical Permission Check
    if (!isAdmin && !isSuperAdmin) {
      if (profile?.role === 'regional_coordinator') {
        const sector = sectors.find(s => s.id === sectorId);
        const mission = missions.find(m => m.id === sector?.missionId);
        if (mission?.regionalId !== profile.regionalId) {
          onToast?.({ message: 'Este setor não pertence à sua regional.', type: 'error' });
          return;
        }
      } else if (profile?.role === 'mission_coordinator') {
        const sector = sectors.find(s => s.id === sectorId);
        if (sector?.missionId !== profile.missionId) {
          onToast?.({ message: 'Este setor não pertence à sua missão.', type: 'error' });
          return;
        }
      } else {
        onToast?.({ message: 'Você não tem permissão para gerenciar acessos.', type: 'error' });
        return;
      }
    }

    const hasAccess = targetUser.allowedSectors.includes(sectorId);
    const newSectors = hasAccess 
      ? targetUser.allowedSectors.filter(id => id !== sectorId)
      : [...targetUser.allowedSectors, sectorId];

    try {
      const { error } = await supabase.from('profiles').update({ allowed_sectors: newSectors }).eq('id', targetUser.uid);
      if (error) throw error;
      if (selectedUser?.uid === targetUser.uid) {
        setSelectedUser({ ...targetUser, allowedSectors: newSectors });
      }
      onToast?.({ message: 'Acesso ao setor atualizado', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao alternar acesso ao setor:", err);
      onToast?.({ message: `Erro ao atualizar acesso: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  if (!isAdmin && !isSuperAdmin && !isCoordinator) return null;

  return (
    <div className="space-y-8 pb-20">
      {/* Tab Navigation */}
      <div className="flex bg-slate-100 p-1 rounded-2xl w-fit mb-8">
        <button 
          onClick={() => setActiveTab('structure')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'structure' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <LayoutGrid size={18} /> Estrutura
        </button>
        <button 
          onClick={() => setActiveTab('users')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'users' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <Users size={18} /> Usuários
        </button>
        <button 
          onClick={() => setActiveTab('codes')}
          className={cn(
            "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
            activeTab === 'codes' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <Key size={18} /> Códigos
        </button>
        {(isAdmin || isSuperAdmin) && (
          <button 
            onClick={() => setActiveTab('links')}
            className={cn(
              "px-6 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2",
              activeTab === 'links' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
            )}
          >
            Vínculos
          </button>
        )}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'structure' && (
          <motion.div key="structure" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-12">
            <section>
              <h3 className="text-2xl font-display font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Map className="text-indigo-600" />
                Gerenciar Regionais
              </h3>
              {(isAdmin || isSuperAdmin) && (
                <form onSubmit={handleCreateRegional} className="flex gap-4 mb-6">
                  <input 
                    type="text" 
                    placeholder="Nome da nova regional (ex: Regional Sul)"
                    value={newRegionalName}
                    onChange={(e) => setNewRegionalName(e.target.value)}
                    className="flex-1 px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  />
                  <button 
                    type="submit" 
                    disabled={isSubmittingRegional}
                    className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    {isSubmittingRegional ? <Loader2 className="animate-spin" size={20} /> : <Plus size={20} />}
                    Criar Regional
                  </button>
                </form>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {regionals.length === 0 ? (
                  <div className="col-span-full py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <p className="text-slate-400 text-sm">Nenhuma regional cadastrada.</p>
                  </div>
                ) : regionals.map(reg => (
                  <div key={reg.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex justify-between items-center">
                    <span className="font-bold text-slate-700">{reg.name}</span>
                    {(isAdmin || isSuperAdmin) && (
                      <button onClick={() => handleDeleteRegional(reg.id)} className="text-slate-300 hover:text-rose-600 transition-colors"><Trash2 size={18} /></button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-2xl font-display font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Globe className="text-indigo-600" />
                Gerenciar Missões
              </h3>
              {(isAdmin || isSuperAdmin || profile?.role === 'regional_coordinator') && (
                <form onSubmit={handleCreateMission} className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <select 
                    value={selectedRegionalId}
                    onChange={(e) => setSelectedRegionalId(e.target.value)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  >
                    <option value="">Selecionar Regional...</option>
                    {regionals.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                  <input 
                    type="text" 
                    placeholder="Nome da nova missão"
                    value={newMissionName}
                    onChange={(e) => setNewMissionName(e.target.value)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                  <button 
                    type="submit" 
                    disabled={isSubmittingMission}
                    className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center gap-2 justify-center disabled:opacity-50"
                  >
                    {isSubmittingMission ? <Loader2 className="animate-spin" size={20} /> : <Plus size={20} />}
                    Criar Missão
                  </button>
                </form>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {missions.length === 0 ? (
                  <div className="col-span-full py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <p className="text-slate-400 text-sm">Nenhuma missão cadastrada.</p>
                  </div>
                ) : missions.map(mission => {
                  const regional = regionals.find(r => r.id === mission.regionalId);
                  return (
                    <div key={mission.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-1">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-bold text-slate-700 block">{mission.name}</span>
                          <span className="text-[10px] text-slate-400 uppercase font-bold">{regional?.name || 'Sem Regional'}</span>
                        </div>
                        {(isAdmin || isSuperAdmin || (profile?.role === 'regional_coordinator' && mission.regionalId === profile?.regionalId)) && (
                          <button onClick={() => handleDeleteMission(mission.id)} className="text-slate-300 hover:text-rose-600 transition-colors"><Trash2 size={18} /></button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="text-2xl font-display font-bold text-slate-900 mb-6 flex items-center gap-2">
                <LayoutGrid className="text-indigo-600" />
                Gerenciar Setores
              </h3>
              {(isAdmin || isSuperAdmin || profile?.role === 'regional_coordinator' || profile?.role === 'mission_coordinator') && (
                <form onSubmit={handleCreateSector} className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                  <select 
                    value={selectedMissionId}
                    onChange={(e) => setSelectedMissionId(e.target.value)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  >
                    <option value="">Selecionar Missão...</option>
                    {missions.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                  <input 
                    type="text" 
                    placeholder="Nome do novo setor"
                    value={newSectorName}
                    onChange={(e) => setNewSectorName(e.target.value)}
                    className="px-4 py-2 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                  <button 
                    type="submit" 
                    disabled={isSubmittingSector}
                    className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center gap-2 justify-center disabled:opacity-50"
                  >
                    {isSubmittingSector ? <Loader2 className="animate-spin" size={20} /> : <Plus size={20} />}
                    Criar Setor
                  </button>
                </form>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sectors.length === 0 ? (
                  <div className="col-span-full py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <p className="text-slate-400 text-sm">Nenhum setor cadastrado.</p>
                  </div>
                ) : sectors.map(sector => {
                  const mission = missions.find(m => m.id === sector.missionId);
                  const canManageSector = isAdmin || isSuperAdmin || 
                    (profile?.role === 'mission_coordinator' && sector.missionId === profile?.missionId) ||
                    (profile?.role === 'regional_coordinator' && mission?.regionalId === profile?.regionalId);
                  
                  return (
                    <div key={sector.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-bold text-slate-700 block">{sector.name}</span>
                          <span className="text-[10px] text-slate-400 uppercase font-bold">{mission?.name || 'Sem Missão'}</span>
                        </div>
                        <div className="flex gap-2">
                          {canManageSector && (
                            <>
                              <button onClick={() => setEditingSector(sector)} className="text-slate-300 hover:text-indigo-600 transition-colors"><Edit2 size={18} /></button>
                              <button onClick={() => handleDeleteSector(sector.id)} className="text-slate-300 hover:text-rose-600 transition-colors"><Trash2 size={18} /></button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </motion.div>
        )}

        {activeTab === 'users' && (
          <motion.div key="users" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <h3 className="text-2xl font-display font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Users className="text-indigo-600" />
              Permissões de Usuários
            </h3>
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Usuário</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Papel</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Setores Permitidos</th>
                    <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map(user => (
                    <tr key={user.uid} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-medium text-slate-900">{user.email}</p>
                        <p className="text-[10px] text-slate-400 font-mono">{user.uid}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${user.role === 'admin' ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-600'}`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-wrap gap-1">
                          {user.allowedSectors?.length > 0 ? (
                            user.allowedSectors.map(sid => {
                              const s = sectors.find(sec => sec.id === sid);
                              return (
                                <span key={sid} className="px-2 py-0.5 bg-indigo-50 text-indigo-600 rounded-md text-[10px] font-medium">
                                  {s?.name || 'Setor Excluído'}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-slate-400 text-[10px]">Nenhum acesso</span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={() => setSelectedUser(user)} 
                            className="text-indigo-600 hover:text-indigo-700 text-xs font-bold"
                          >
                            Gerenciar Acessos
                          </button>
                          
                          {(isAdmin || isSuperAdmin) && user.uid !== authUser?.id && (
                            <button 
                              onClick={() => handleDeleteUser(user)}
                              disabled={isDeletingUser === user.uid}
                              className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl border border-rose-100 transition-all disabled:opacity-50 flex items-center gap-2 group"
                              title="Excluir Usuário permanentemente"
                            >
                              {isDeletingUser === user.uid ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} className="group-hover:scale-110 transition-transform" />}
                              <span className="text-[10px] font-bold uppercase pr-1">Excluir</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {activeTab === 'links' && (isAdmin || isSuperAdmin) && (
          <motion.div key="links" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <EntityLinksPanel regionals={regionals} missions={missions} sectors={sectors} onToast={onToast} />
          </motion.div>
        )}

        {activeTab === 'codes' && (
          <motion.div key="codes" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-8">
            <section>
              <h3 className="text-2xl font-display font-bold text-slate-900 mb-6 flex items-center gap-2">
                <Key className="text-indigo-600" />
                Gerenciar Códigos de Acesso
              </h3>
              <form onSubmit={handleCreateCode} className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tipo</label>
                  <select 
                    value={newCodeType}
                    onChange={(e) => {
                      setNewCodeType(e.target.value as any);
                      setNewCodeTargetId('');
                    }}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                  >
                    <option value="regional">Regional</option>
                    <option value="mission">Missão</option>
                    <option value="sector">Setor</option>
                  </select>
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Alvo</label>
                  <select 
                    value={newCodeTargetId}
                    onChange={(e) => setNewCodeTargetId(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                    required
                  >
                    <option value="">Selecionar...</option>
                    {newCodeType === 'regional' && regionals.map(r => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                    {newCodeType === 'mission' && missions.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({regionals.find(r => r.id === m.regionalId)?.name || 'Regional?'})
                      </option>
                    ))}
                    {newCodeType === 'sector' && sectors.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({missions.find(m => m.id === s.missionId)?.name || 'Missão?'})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Código</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                      placeholder="EX: MISS-123"
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm font-mono"
                      required
                    />
                    <button 
                      type="button"
                      onClick={() => setNewCode(generateAccessCode())}
                      className="p-2 text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors"
                      title="Gerar Aleatório"
                    >
                      <Globe size={18} />
                    </button>
                  </div>
                </div>
                <div className="md:col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Limite de Uso</label>
                  <input 
                    type="number" 
                    value={newCodeLimit}
                    onChange={(e) => setNewCodeLimit(Number(e.target.value))}
                    min="1"
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-sm"
                    required
                  />
                </div>
                <div className="md:col-span-1 flex items-end">
                  <button type="submit" className="w-full bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold hover:bg-indigo-700 transition-colors flex items-center gap-2 justify-center">
                    <Plus size={18} /> Criar
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {codes.map(code => {
                  let targetName = '---';
                  if (code.type === 'regional') targetName = regionals.find(r => r.id === code.targetId)?.name || 'Regional Excluída';
                  if (code.type === 'mission') targetName = missions.find(m => m.id === code.targetId)?.name || 'Missão Excluída';
                  if (code.type === 'sector') targetName = sectors.find(s => s.id === code.targetId)?.name || 'Setor Excluído';

                  return (
                    <div key={code.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-mono font-bold text-indigo-600 text-lg">{code.id}</span>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[8px] font-bold uppercase">{code.type}</span>
                            <span className="text-[10px] text-slate-400 font-medium truncate max-w-[120px]">{targetName}</span>
                          </div>
                        </div>
                        <button onClick={() => handleDeleteCode(code.id)} className="text-slate-300 hover:text-rose-600 transition-colors"><Trash2 size={18} /></button>
                      </div>
                      
                      <div className="flex items-center justify-between pt-2 border-t border-slate-50">
                        <div className="flex flex-col">
                          <span className="text-[8px] font-bold text-slate-400 uppercase">Uso</span>
                          <span className="text-xs font-bold text-slate-700">{code.usedCount} / {code.usageLimit}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input 
                            type="number" 
                            defaultValue={code.usageLimit}
                            onBlur={(e) => handleUpdateCodeLimit(code.id, Number(e.target.value))}
                            className="w-16 px-2 py-1 bg-slate-50 border border-slate-100 rounded text-xs font-bold focus:ring-1 focus:ring-indigo-500 outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editingSector && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-display font-bold">Editar Setor</h3>
                <button onClick={() => setEditingSector(null)} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
              </div>
              <form onSubmit={handleUpdateSector} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome do Setor</label>
                  <input 
                    value={editingSector.name || ''}
                    onChange={e => setEditingSector({ ...editingSector, name: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Missão Vinculada</label>
                  <select 
                    value={editingSector.missionId || ''}
                    onChange={e => setEditingSector({ ...editingSector, missionId: e.target.value })}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    required
                  >
                    {missions.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({regionals.find(r => r.id === m.regionalId)?.name})
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors mt-4 flex items-center justify-center gap-2">
                  <Save size={20} /> Salvar Alterações
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedUser && (
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h3 className="text-xl font-display font-bold">Gerenciar Acessos</h3>
                  <p className="text-xs text-slate-500">{selectedUser.email}</p>
                </div>
                <button onClick={() => setSelectedUser(null)} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
              </div>
              
              <div className="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Papel do Usuário</label>
                  <select 
                    value={selectedUser.role || ''}
                    onChange={(e) => handleUpdateUserRole(selectedUser, e.target.value as UserRole)}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                  >
                    <option value="user">Usuário (Visualizador)</option>
                    <option value="sector_coordinator">Coordenador de Setor</option>
                    <option value="mission_coordinator">Coordenador de Missão</option>
                    <option value="regional_coordinator">Coordenador de Regional</option>
                    <option value="admin">Administrador Global</option>
                  </select>
                </div>

                {selectedUser.role === 'regional_coordinator' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Regional Vinculada</label>
                    <select 
                      value={selectedUser.regionalId || ''}
                      onChange={(e) => handleUpdateUserRole(selectedUser, selectedUser.role, e.target.value)}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="">Selecionar Regional...</option>
                      {regionals.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  </div>
                )}

                {selectedUser.role === 'mission_coordinator' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Missão Vinculada</label>
                    <select 
                      value={selectedUser.missionId || ''}
                      onChange={(e) => handleUpdateUserRole(selectedUser, selectedUser.role, e.target.value)}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="">Selecionar Missão...</option>
                      {missions.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </div>
                )}

                {(selectedUser.role === 'sector_coordinator' || selectedUser.role === 'user') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Setores Permitidos</label>
                    <div className="space-y-2">
                      {sectors.map(sector => {
                        const hasAccess = selectedUser.allowedSectors?.includes(sector.id);
                        return (
                          <button
                            key={sector.id}
                            onClick={() => toggleSectorAccess(selectedUser, sector.id)}
                            className={`w-full flex items-center justify-between p-3 rounded-xl border text-sm transition-all ${
                              hasAccess 
                                ? 'border-indigo-600 bg-indigo-50 text-indigo-700' 
                                : 'border-slate-200 hover:border-indigo-300 text-slate-600'
                            }`}
                          >
                            <span className="font-bold">{sector.name}</span>
                            {hasAccess && <Check size={16} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {(isAdmin || isSuperAdmin) && selectedUser.uid !== authUser?.id && (
                <div className="mt-8 pt-6 border-t border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-3 text-center">Zona de Perigo</p>
                  <button 
                    onClick={() => {
                      if (confirm('Tem certeza que deseja excluir permanentemente este perfil?')) {
                        handleDeleteUser(selectedUser);
                        setSelectedUser(null);
                      }
                    }}
                    disabled={isDeletingUser === selectedUser.uid}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white border border-rose-100 text-rose-500 rounded-2xl hover:bg-rose-50 transition-all font-bold text-sm"
                  >
                    {isDeletingUser === selectedUser.uid ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={18} />}
                    Excluir Usuário Permanentemente
                  </button>
                </div>
              )}

              <button onClick={() => setSelectedUser(null)} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold mt-4 hover:bg-slate-800 transition-colors">Concluído</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
