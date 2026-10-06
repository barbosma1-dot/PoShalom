import React, { useState, useMemo, useEffect, useCallback } from 'react';
import ProfileView from './components/ProfileView';
import { 
  LayoutDashboard, 
  Calendar, 
  TrendingUp, 
  TrendingDown, 
  Plus, 
  ChevronRight, 
  ArrowLeft,
  DollarSign,
  PieChart as PieChartIcon,
  BarChart3,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Sparkles,
  Loader2,
  Trash2,
  Edit2,
  Save,
  X,
  Church,
  History,
  FileText,
  Download,
  LogOut,
  Shield,
  Layers,
  User as UserIcon,
  Menu,
  Settings,
  Map,
  Globe,
  LayoutGrid
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  Legend
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { Event, BudgetItem, Sector, BudgetSummary, Transaction, EventType, Mission, UserRole, Regional } from './types';
import { SECTORS } from './constants';
import { cn, formatCurrency, calculatePercentageChange } from './lib/utils';
import * as XLSX from 'xlsx';
import CashFlowView from './components/CashFlowView';
import ComparisonView from './components/ComparisonView';
import AdminPanel from './components/AdminPanel';
import { supabase, isConfigured } from './lib/supabase';
import { useAuth } from './AuthContext';

const COLORS = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6'];

export default function App() {
  const { user, profile, loading, login, register, logout, joinSector, isAdmin, isSuperAdmin, isRegionalCoord, isMissionCoord, isSectorCoord, isAuthReady } = useAuth();
  
  // A IA está disponível através do servidor full-stack do aplicativo
  const ai = true;
  
  const [regionals, setRegionals] = useState<Regional[]>([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [availableSectors, setAvailableSectors] = useState<Sector[]>([]);
  
  const [selectedRegionalId, setSelectedRegionalId] = useState<string | null>(() => localStorage.getItem('selectedRegionalId'));
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(() => localStorage.getItem('selectedMissionId'));
  const [selectedSectorId, setSelectedSectorId] = useState<string | null>(() => localStorage.getItem('selectedSectorId'));
  
  useEffect(() => {
    if (selectedRegionalId) localStorage.setItem('selectedRegionalId', selectedRegionalId);
    else localStorage.removeItem('selectedRegionalId');
  }, [selectedRegionalId]);

  useEffect(() => {
    if (selectedMissionId) localStorage.setItem('selectedMissionId', selectedMissionId);
    else localStorage.removeItem('selectedMissionId');
  }, [selectedMissionId]);

  useEffect(() => {
    if (selectedSectorId) localStorage.setItem('selectedSectorId', selectedSectorId);
    else localStorage.removeItem('selectedSectorId');
  }, [selectedSectorId]);
  
  const [joinCode, setJoinCode] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [joinMessage, setJoinMessage] = useState<{ text: string, type: 'success' | 'error' } | null>(null);
  const [isGeneratingCashFlow, setIsGeneratingCashFlow] = useState(false);
  const [isGeneratingData, setIsGeneratingData] = useState(false);
  
  const [events, setEvents] = useState<Event[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const localSectors = useMemo(() => Array.from(new Set(availableSectors.map(s => s.name))), [availableSectors]);
  
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'events' | 'cash-flow' | 'comparison' | 'admin' | 'profile'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ open: boolean, id: string, name: string } | null>(null);
  const [isAddingYear, setIsAddingYear] = useState<{ open: boolean, eventName: string, defaultYear: number }>({ open: false, eventName: '', defaultYear: new Date().getFullYear() });
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [isDeletingYear, setIsDeletingYear] = useState(false);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' | 'info' } | null>(null);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [newEventType, setNewEventType] = useState<EventType>('Evento');
  const [editingEventDetails, setEditingEventDetails] = useState<Event | null>(null);
  const [comparisonMode, setComparisonMode] = useState<'actual-vs-last-actual' | 'planned-vs-last-planned' | 'actual-vs-planned'>('actual-vs-planned');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const canManage = isAdmin || isSuperAdmin || isRegionalCoord || isMissionCoord || isSectorCoord;

  const fetchMetadata = useCallback(async () => {
    try {
      const { data: allRegionals } = await supabase.from('regionals').select('*');
      if (allRegionals) {
        let filtered = allRegionals;
        if (!isAdmin && !isSuperAdmin) {
          if (profile?.regionalId) {
            filtered = allRegionals.filter(r => r.id === profile.regionalId);
          } else if (profile?.role !== 'user') {
            // Keep all if we don't have a specific regional yet but have a role
          }
        }
        setRegionals(filtered);
      }

      const { data: allMissions } = await supabase.from('missions').select('*');
      if (allMissions) {
        const mapped = allMissions.map(m => ({ id: m.id, regionalId: m.regional_id, name: m.name }));
        let filtered = mapped;
        if (!isAdmin && !isSuperAdmin) {
          if (profile?.role === 'regional_coordinator') {
            filtered = mapped.filter(m => m.regionalId === profile?.regionalId);
          } else if (profile?.role === 'mission_coordinator' || profile?.role === 'sector_coordinator') {
            if (profile?.missionId) {
              filtered = mapped.filter(m => m.id === profile?.missionId);
            }
          }
        }
        setMissions(filtered);
      }

      const { data: allSectors } = await supabase.from('sectors').select('*');
      if (allSectors) {
        const mappedSectors = allSectors.map(s => ({ id: s.id, missionId: s.mission_id, name: s.name, description: s.description, area: s.area ?? null }));
        let filtered = mappedSectors;
        if (!isAdmin && !isSuperAdmin) {
          filtered = mappedSectors.filter(s => {
            if (profile?.role === 'regional_coordinator') {
              // Get missions for the regional the profile belongs to
              // Since we might not have 'missions' state updated yet, we use allMissions
              const regionalMissions = (allMissions || []).filter(m => m.regional_id === profile.regionalId).map(m => m.id);
              return regionalMissions.includes(s.missionId);
            }
            if (profile?.role === 'mission_coordinator') {
              return s.missionId === profile.missionId;
            }
            if (profile?.role === 'sector_coordinator') {
              return profile?.allowedSectors.includes(s.id);
            }
            return false;
          });
        }
        setAvailableSectors(filtered);
      }
    } catch (err: any) {
      console.error("Erro ao carregar metadados:", err);
      const isFetchError = err.message?.includes('fetch') || err.message?.includes('NetworkError');
      if (isFetchError) {
        setToast({ message: "Falha na conexão com o banco de dados. Verifique suas configurações.", type: "error" });
      }
    }
  }, [isAdmin, isSuperAdmin, profile, missions]);

  const handleDeleteYear = async () => {
    if (selectedYear === -1) return;
    if (!confirm(`TEM CERTEZA? Isso apagará DEFINITIVAMENTE todos os projetos e transações do ano ${selectedYear}. Esta ação não pode ser desfeita.`)) return;

    setIsDeletingYear(true);
    try {
      // Find events for this year to know which transactions to delete?
      // Actually transactions are linked by date mostly, but some by eventId.
      // The transactions table doesn't have a year column, it has a date column.
      
      const startOfYear = `${selectedYear}-01-01`;
      const endOfYear = `${selectedYear}-12-31`;

      // 1. Delete transactions of that year
      const { error: txError } = await supabase.from('transactions')
        .delete()
        .gte('date', startOfYear)
        .lte('date', endOfYear);
      
      if (txError) throw txError;

      // 2. Delete events of that year
      const { error: evError } = await supabase.from('events')
        .delete()
        .eq('year', selectedYear);
      
      if (evError) throw evError;

      setToast({ message: `Todos os dados de ${selectedYear} foram excluídos.`, type: 'success' });
      
      // Update local state optimistically
      setEvents(prev => prev.filter(e => e.year !== selectedYear));
      setTransactions(prev => prev.filter(t => new Date(t.date).getFullYear() !== selectedYear));
      
      // Change year
      const remainingYears = allAvailableYears.filter(y => y !== selectedYear);
      if (remainingYears.length > 0) {
        setSelectedYear(remainingYears[0]);
      } else {
        setSelectedYear(new Date().getFullYear());
      }

    } catch (err: any) {
      console.error("Erro ao excluir ano:", err);
      setToast({ message: `Erro ao excluir ano: ${err.message}`, type: 'error' });
    } finally {
      setIsDeletingYear(false);
    }
  };

  const fetchData = useCallback(async () => {
    if (!isAuthReady || !user || !isConfigured) return;
    
    try {
      let eventsQuery = supabase.from('events').select('*');
      let txQuery = supabase.from('transactions').select('*');

      if (selectedSectorId) {
        eventsQuery = eventsQuery.eq('sector_id', selectedSectorId);
        txQuery = txQuery.eq('sector_id', selectedSectorId);
      } else if (selectedMissionId) {
        const missionSectors = availableSectors.filter(s => s.missionId === selectedMissionId).map(s => s.id);
        eventsQuery = eventsQuery.in('sector_id', missionSectors);
        txQuery = txQuery.in('sector_id', missionSectors);
      } else if (selectedRegionalId) {
        const missionIdsInRegional = missions.filter(m => m.regionalId === selectedRegionalId).map(m => m.id);
        const regionalSectors = availableSectors.filter(s => missionIdsInRegional.includes(s.missionId)).map(s => s.id);
        eventsQuery = eventsQuery.in('sector_id', regionalSectors);
        txQuery = txQuery.in('sector_id', regionalSectors);
      }

      const [{ data: eventsData, error: eventsError }, { data: txData, error: txError }] = await Promise.all([
        eventsQuery,
        txQuery
      ]);

      if (eventsError) throw eventsError;
      if (txError) throw txError;

      if (eventsData) {
        const mappedEvents = eventsData.map(e => ({
          id: e.id,
          sectorId: e.sector_id,
          name: e.name,
          date: e.date,
          year: e.year,
          type: e.type,
          items: e.items || []
        } as Event));
        setEvents(mappedEvents);
      }

      if (txData) {
        const mappedTx = txData.map(t => ({
          id: t.id,
          sectorId: t.sector_id,
          date: t.date,
          description: t.description,
          amount: parseFloat(t.amount),
          type: t.type,
          account: t.account,
          receiptUrl: t.receipt_url,
          eventId: t.event_id
        } as Transaction));
        setTransactions(mappedTx);
      }
    } catch (err: any) {
      console.error("Erro ao buscar dados:", err);
      const isFetchError = err.message?.includes('fetch') || err.message?.includes('NetworkError');
      if (isFetchError) {
        setToast({ message: "Falha na conexão com o banco de dados. Verifique suas configurações.", type: "error" });
      } else {
        setToast({ message: "Erro ao carregar dados do Supabase", type: "error" });
      }
    }
  }, [isAuthReady, user, selectedSectorId, selectedMissionId, selectedRegionalId, availableSectors, missions]);

  // Load available regionals, missions and sectors
  useEffect(() => {
    if (isAuthReady && user) {
      fetchMetadata();
    }
  }, [isAuthReady, user, fetchMetadata]);

  // Handle cascading selection
  useEffect(() => {
    if (selectedRegionalId && missions.length > 0) {
      const currentMission = missions.find(m => m.id === selectedMissionId);
      if (!currentMission || currentMission.regionalId !== selectedRegionalId) {
        const availableInRegional = missions.filter(m => m.regionalId === selectedRegionalId);
        if (!(isAdmin || isSuperAdmin) && availableInRegional.length === 1) {
          setSelectedMissionId(availableInRegional[0].id);
        } else if (availableInRegional.length === 0) {
           setSelectedMissionId(null);
        }
      }
    }
  }, [selectedRegionalId, missions, selectedMissionId, isAdmin, isSuperAdmin]);

  useEffect(() => {
    if (selectedMissionId && availableSectors.length > 0) {
      const currentSector = availableSectors.find(s => s.id === selectedSectorId);
      if (!currentSector || currentSector.missionId !== selectedMissionId) {
        const availableInMission = availableSectors.filter(s => s.missionId === selectedMissionId);
        if (!(isAdmin || isSuperAdmin) && availableInMission.length === 1) {
          setSelectedSectorId(availableInMission[0].id);
        } else if (availableInMission.length === 0) {
          setSelectedSectorId(null);
        }
      }
    }
  }, [selectedMissionId, availableSectors, selectedSectorId, isAdmin, isSuperAdmin]);

  const canEdit = useMemo(() => {
    if (isSuperAdmin || isAdmin) return true;
    if (profile?.role === 'regional_coordinator') {
      const currentSector = availableSectors.find(s => s.id === selectedSectorId);
      const currentMission = missions.find(m => m.id === currentSector?.missionId);
      return currentMission?.regionalId === profile?.regionalId;
    }
    if (profile?.role === 'mission_coordinator') {
      const currentSector = availableSectors.find(s => s.id === selectedSectorId);
      return currentSector?.missionId === profile?.missionId;
    }
    if (profile?.role === 'sector_coordinator') {
      return profile?.allowedSectors.includes(selectedSectorId || '');
    }
    return false;
  }, [isSuperAdmin, isAdmin, profile, selectedSectorId, availableSectors, missions]);

  // Subscribe to changes
  useEffect(() => {
    if (!isAuthReady || !user) return;
    
    fetchData();

    const eventsSubscription = supabase.channel('events-data')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, fetchData)
      .subscribe();
      
    const txSubscription = supabase.channel('tx-data')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions' }, fetchData)
      .subscribe();

    return () => {
      eventsSubscription.unsubscribe();
      txSubscription.unsubscribe();
    };
  }, [isAuthReady, user, fetchData]);

  // Handlers
  const filteredEvents = useMemo(() => 
    selectedYear === -1 ? events : events.filter(e => e.year === selectedYear), [events, selectedYear]
  );

  const filteredTransactions = useMemo(() => 
    selectedYear === -1 ? transactions : transactions.filter(t => new Date(t.date).getFullYear() === selectedYear), [transactions, selectedYear]
  );

  const filteredEventsForList = useMemo(() => {
    const seen = new Set();
    const result = [];
    const sortedEvents = [...events].sort((a, b) => b.year - a.year);
    const baseEvents = selectedYear === -1 
      ? sortedEvents 
      : sortedEvents.filter(e => e.year === selectedYear);
      
    for (const event of baseEvents) {
      const key = `${event.name}-${event.sectorId}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(event);
      }
    }
    return result;
  }, [events, selectedYear]);

  const selectedEvent = useMemo(() => 
    events.find(e => e.id === selectedEventId), [events, selectedEventId]
  );

  const eventInstances = useMemo(() => {
    if (!selectedEvent) return [];
    return events.filter(e => e.name === selectedEvent.name && e.sectorId === selectedEvent.sectorId).sort((a, b) => b.year - a.year);
  }, [events, selectedEvent]);

  const eventSummary = useMemo(() => {
    if (!selectedEvent) return null;
    return selectedEvent.items.reduce((acc, item) => {
      const category = item.category || (item.type === 'revenue' ? 'receita' : 'custo');
      
      if (item.type === 'revenue') {
        acc.revenueActual += item.actualAmount;
        acc.revenuePlanned += item.plannedAmount;
        if (category === 'receita') acc.receitaSum += item.actualAmount;
        if (category === 'venda') acc.vendaSum += item.actualAmount;
      } else {
        acc.expenseActual += item.actualAmount;
        acc.expensePlanned += item.plannedAmount;
        if (category === 'custo') acc.custoSum += item.actualAmount;
        if (category === 'despesa') acc.despesaSum += item.actualAmount;
      }
      return acc;
    }, {
      revenueActual: 0,
      revenuePlanned: 0,
      expenseActual: 0,
      expensePlanned: 0,
      receitaSum: 0,
      vendaSum: 0,
      custoSum: 0,
      despesaSum: 0
    });
  }, [selectedEvent]);

  const eventCalculations = useMemo(() => {
    if (!eventSummary) return null;
    const resultBefore = eventSummary.revenueActual - eventSummary.expenseActual;
    const communion = resultBefore * 0.10;
    const economate = (resultBefore - communion) * 0.30;
    const finalResult = resultBefore - communion - economate;
    const safetyMargin = eventSummary.revenueActual > 0 ? (finalResult / eventSummary.revenueActual) * 100 : 0;
    return { resultBefore, communion, economate, finalResult, safetyMargin };
  }, [eventSummary]);

  const allAvailableYears = useMemo(() => {
    const years = new Set<number>();
    events.forEach(e => years.add(e.year));
    transactions.forEach(t => years.add(new Date(t.date).getFullYear()));
    if (years.size === 0) years.add(new Date().getFullYear());
    return Array.from(years).sort((a, b) => b - a);
  }, [events, transactions]);

  const handleCreateEvent = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedSectorId) {
      setToast({ message: 'Por favor, selecione um Setor antes de criar um projeto.', type: 'error' });
      return;
    }

    const formData = new FormData(e.currentTarget);
    const yearsStr = formData.get('year') as string;
    const years = yearsStr.split(',').map(y => Number(y.trim())).filter(y => !isNaN(y));
    const name = formData.get('name') as string;
    const date = formData.get('date') as string || '';
    const type = formData.get('type') as any;

    const targetYears = years.length > 0 ? years : [new Date().getFullYear()];

    try {
      const insertedEvents: Event[] = [];
      for (const year of targetYears) {
        const { data, error } = await supabase.from('events').insert({
          sector_id: selectedSectorId,
          name,
          date,
          year,
          type,
          items: []
        }).select();
        
        if (error) throw error;
        if (data && data[0]) {
          insertedEvents.push({
            id: data[0].id,
            sectorId: data[0].sector_id,
            name: data[0].name,
            date: data[0].date,
            year: data[0].year,
            type: data[0].type,
            items: data[0].items || []
          });
        }
      }
      
      // OPTIMISTIC
      setEvents(prev => [...prev, ...insertedEvents]);
      
      setIsCreatingEvent(false);
      setToast({ message: 'Projeto criado com sucesso!', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao criar projeto:", err);
      setToast({ message: `Erro ao criar projeto: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleUpdateEventDetails = async (updatedEvent: Event) => {
    if (!selectedSectorId) return;
    
    // OPTIMISTIC
    setEvents(prev => prev.map(e => e.id === updatedEvent.id ? updatedEvent : e));
    setEditingEventDetails(null);

    try {
      const { error } = await supabase.from('events').update({
        name: updatedEvent.name,
        date: updatedEvent.date,
        year: updatedEvent.year,
        type: updatedEvent.type,
        items: updatedEvent.items
      }).eq('id', updatedEvent.id);
      
      if (error) throw error;
      setToast({ message: 'Alterações salvas com sucesso!', type: 'success' });
    } catch (err: any) {
      console.error("Erro ao atualizar projeto:", err);
      setToast({ message: 'Erro ao salvar alterações. Sincronizando...', type: 'error' });
      await fetchData();
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!selectedSectorId) return;
    try {
      const { error } = await supabase.from('events').delete().eq('id', id);
      if (error) throw error;
      setSelectedEventId(null);
      setConfirmDelete(null);
      setToast({ message: 'Projeto excluído com sucesso', type: 'success' });
    } catch (err) {
      console.error("Erro ao excluir projeto:", err);
      setToast({ message: 'Erro ao excluir projeto', type: 'error' });
    }
  };

  const globalSummary = useMemo(() => {
    const summary = filteredEvents.reduce((acc, event) => {
      event.items.forEach(item => {
        if (item.type === 'revenue') {
          acc.totalPlannedRevenue += item.plannedAmount;
          acc.totalActualRevenue += item.actualAmount;
          if (item.category === 'receita') {
            acc.totalRevenueOnly += item.actualAmount;
            acc.totalRevenuePlanned += item.plannedAmount;
          }
          if (item.category === 'venda') {
            acc.totalSalesOnly += item.actualAmount;
            acc.totalSalesPlanned += item.plannedAmount;
          }
          if (event.type === 'Evento') acc.eventRevenue += item.actualAmount;
          if (event.type === 'Setor') acc.sectorRevenue += item.actualAmount;
        } else {
          acc.totalPlannedExpense += item.plannedAmount;
          acc.totalActualExpense += item.actualAmount;
          acc.totalLastYearExpense += item.lastYearAmount;
          if (item.category === 'custo') {
            acc.totalCostsOnly += item.actualAmount;
            acc.totalCostsPlanned += item.plannedAmount;
          }
          if (item.category === 'despesa') {
            acc.totalExpensesOnly += item.actualAmount;
            acc.totalExpensesPlanned += item.plannedAmount;
          }
          if (event.type === 'Evento') acc.eventExpense += item.actualAmount;
          if (event.type === 'Setor') acc.sectorExpense += item.actualAmount;
        }
      });
      return acc;
    }, {
      totalPlannedRevenue: 0,
      totalActualRevenue: 0,
      totalRevenueOnly: 0,
      totalRevenuePlanned: 0,
      totalSalesOnly: 0,
      totalSalesPlanned: 0,
      totalPlannedExpense: 0,
      totalActualExpense: 0,
      totalCostsOnly: 0,
      totalCostsPlanned: 0,
      totalExpensesOnly: 0,
      totalExpensesPlanned: 0,
      totalLastYearExpense: 0,
      netPlanned: 0,
      netActual: 0,
      eventRevenue: 0,
      eventExpense: 0,
      sectorRevenue: 0,
      sectorExpense: 0
    });
    summary.netPlanned = summary.totalPlannedRevenue - summary.totalPlannedExpense;
    summary.netActual = summary.totalActualRevenue - summary.totalActualExpense;
    return summary;
  }, [filteredEvents]);

  const chartData = useMemo(() => {
    return filteredEvents.map(event => {
      const revenue = event.items.filter(i => i.type === 'revenue').reduce((sum, i) => sum + i.actualAmount, 0);
      const expense = event.items.filter(i => i.type === 'expense').reduce((sum, i) => sum + i.actualAmount, 0);
      return {
        name: event.name,
        Receita: revenue,
        Despesa: expense,
      };
    });
  }, [filteredEvents]);

  const sectorData = useMemo(() => {
    const sectorsMap: Record<string, number> = {};
    filteredEvents.forEach(event => {
      event.items.forEach(item => {
        if (item.type === 'expense') {
          sectorsMap[item.sector] = (sectorsMap[item.sector] || 0) + item.actualAmount;
        }
      });
    });
    return Object.entries(sectorsMap).map(([name, value]) => ({ name, value }));
  }, [filteredEvents]);

  const handleUpdateItem = async (eventId: string, itemId: string, updates: Partial<BudgetItem>) => {
    const targetEvent = events.find(e => e.id === eventId);
    const targetItem = targetEvent?.items.find(i => i.id === itemId);
    if (!targetEvent || !targetItem) return;

    try {
      const updatedItems = targetEvent.items.map(item => item.id === itemId ? { ...item, ...updates } : item);
      const { error } = await supabase.from('events').update({ items: updatedItems }).eq('id', eventId);
      if (error) throw error;

      // Sync description across years if needed
      if (updates.description) {
        const otherYearEvents = events.filter(e => e.name === targetEvent.name && e.id !== eventId);
        for (const ev of otherYearEvents) {
          const syncItems = ev.items.map(item => item.description === targetItem.description ? { ...item, description: updates.description } : item);
          await supabase.from('events').update({ items: syncItems }).eq('id', ev.id);
        }
      }
      
      await fetchData();
    } catch (err: any) {
      console.error("Erro ao atualizar item:", err);
      setToast({ message: `Erro ao atualizar item: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleDeleteItem = async (eventId: string, itemId: string) => {
    const targetEvent = events.find(e => e.id === eventId);
    if (!targetEvent) return;

    try {
      const updatedItems = targetEvent.items.filter(item => item.id !== itemId);
      const { error } = await supabase.from('events').update({ items: updatedItems }).eq('id', eventId);
      if (error) throw error;
      
      await fetchData();
    } catch (err: any) {
      console.error("Erro ao excluir item:", err);
      setToast({ message: `Erro ao excluir item: ${err.message || 'Erro desconhecido'}`, type: 'error' });
    }
  };

  const handleAddYearToEvent = async (eventName: string, newYear: number) => {
    if (!selectedSectorId) return;
    
    // Find the most recent year of this event to use as template
    const templateEvent = [...events]
      .filter(e => e.name === eventName)
      .sort((a, b) => b.year - a.year)[0];
      
    if (!templateEvent) return;

    // Check if year already exists for this event
    if (events.some(e => e.name === eventName && e.year === newYear)) {
      setToast({ message: 'Este ano já existe para este projeto', type: 'error' });
      return;
    }

    const newEvent = {
      sector_id: selectedSectorId,
      name: templateEvent.name,
      type: templateEvent.type,
      year: newYear,
      date: '',
      items: templateEvent.items.map(item => ({
        ...item,
        id: Math.random().toString(36).substr(2, 9),
        lastYearAmount: item.actualAmount,
        actualAmount: 0,
        plannedAmount: item.plannedAmount
      }))
    };

    try {
      const { data, error } = await supabase.from('events').insert(newEvent).select().single();
      if (error) throw error;
      if (data) {
        setSelectedEventId(data.id);
      }
      setIsAddingYear({ ...isAddingYear, open: false });
      setToast({ message: 'Novo ano adicionado com sucesso!', type: 'success' });
    } catch (err) {
      console.error("Erro ao adicionar ano:", err);
      setToast({ message: 'Erro ao adicionar ano', type: 'error' });
    }
  };

  const handleAddItem = async (eventId: string, type: 'revenue' | 'expense') => {
    if (!selectedSectorId) return;
    const targetEvent = events.find(e => e.id === eventId);
    if (!targetEvent) return;

    const description = type === 'revenue' ? 'Nova Receita' : 'Nova Despesa';
    const sectorName = availableSectors.find(s => s.id === selectedSectorId)?.name || 'Outros';

    // Same name events across DIFFERENT YEARS
    const sameNameEvents = events.filter(e => e.name === targetEvent.name && e.sectorId === targetEvent.sectorId);
    
    // OPTIMISTIC UPDATE
    setEvents(prev => prev.map(ev => {
      if (ev.name === targetEvent.name && ev.sectorId === targetEvent.sectorId) {
        const finalDesc = ev.items.some(i => i.description === description) 
          ? `${description} ${ev.items.length + 1}` 
          : description;
        const newItem: BudgetItem = {
          id: Math.random().toString(36).substr(2, 9),
          description: finalDesc,
          sector: sectorName,
          type,
          category: type === 'revenue' ? 'receita' : 'custo',
          plannedAmount: 0,
          actualAmount: 0,
          lastYearAmount: 0
        };
        return { ...ev, items: [...ev.items, newItem] };
      }
      return ev;
    }));

    try {
      // Parallel DB updates
      await Promise.all(sameNameEvents.map(async (ev) => {
        const finalDesc = ev.items.some(i => i.description === description) 
          ? `${description} ${ev.items.length + 1}` 
          : description;
        const newItem: BudgetItem = {
          id: Math.random().toString(36).substr(2, 9),
          description: finalDesc,
          sector: sectorName,
          type,
          category: type === 'revenue' ? 'receita' : 'custo',
          plannedAmount: 0,
          actualAmount: 0,
          lastYearAmount: 0
        };
        const updatedItems = [...ev.items, newItem];
        return supabase.from('events').update({ items: updatedItems }).eq('id', ev.id);
      }));
    } catch (err: any) {
      console.error("Erro ao adicionar item:", err);
      setToast({ message: `Erro ao adicionar item: ${err.message || 'Erro desconhecido'}`, type: 'error' });
      await fetchData(); // Rollback if needed
    }
  };

  const handleGenerateSectorData = async () => {
    if (!selectedSectorId) return;
    const sectorName = availableSectors.find(s => s.id === selectedSectorId)?.name;
    if (!sectorName) return;

    setIsGeneratingData(true);
    try {
      const response = await fetch("/api/gemini/generate-sector-data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ sectorName, selectedYear })
      });

      if (!response.ok) {
        throw new Error(`Erro na resposta do servidor: ${response.statusText}`);
      }

      const data = await response.json();
      
      // Save events
      for (const event of data.events) {
        const { error } = await supabase.from('events').insert({
          ...event,
          sector_id: selectedSectorId,
          items: (event.items || []).map((item: any) => ({ ...item, id: Math.random().toString(36).substr(2, 9) }))
        });
        if (error) throw error;
      }

      // Save transactions
      for (const tx of data.transactions) {
        const { error } = await supabase.from('transactions').insert({
          ...tx,
          sector_id: selectedSectorId
        });
        if (error) throw error;
      }

      setToast({ message: "Dados gerados com sucesso!", type: "success" });
    } catch (error) {
      console.error("Erro ao gerar dados com IA:", error);
      setToast({ message: "Erro ao gerar dados. Tente novamente ou verifique se a chave de IA está configurada.", type: "error" });
    } finally {
      setIsGeneratingData(false);
    }
  };

  const handleSuggestWithAI = async () => {
    if (!selectedEventId || !selectedEvent || !selectedSectorId) return;
    
    setIsSuggesting(true);
    try {
      const response = await fetch("/api/gemini/suggest-budget-items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ eventName: selectedEvent.name, localSectors })
      });

      if (!response.ok) {
        throw new Error(`Erro na resposta do servidor: ${response.statusText}`);
      }

      const suggestions = await response.json();
      const newItems: BudgetItem[] = suggestions.map((s: any) => ({
        ...s,
        id: Math.random().toString(36).substr(2, 9)
      }));

      const updatedItems = [...selectedEvent.items, ...newItems];
      await supabase.from('events').update({ items: updatedItems }).eq('id', selectedEventId);
      setToast({ message: "Sugestões inseridas com sucesso!", type: "success" });
    } catch (error) {
      console.error("Erro ao sugerir com IA:", error);
      setToast({ message: "Não foi possível carregar sugestões da IA.", type: "error" });
    } finally {
      setIsSuggesting(false);
    }
  };

  const exportAllToExcel = async () => {
    try {
      setToast({ message: "Preparando exportação...", type: "info" });
      
      const { data: allEvents } = await supabase.from('events').select('*');
      const { data: allTransactions } = await supabase.from('transactions').select('*');
      const { data: allRegionals } = await supabase.from('regionals').select('*');
      const { data: allMissions } = await supabase.from('missions').select('*');
      const { data: allSectorsData } = await supabase.from('sectors').select('*');

      const wb = XLSX.utils.book_new();

      // Transações
      if (allTransactions && allTransactions.length > 0) {
        const txData = allTransactions.map(t => ({
          'Data': t.date,
          'Descrição': t.description,
          'Valor': t.amount,
          'Tipo': t.type,
          'Conta': t.account,
          'Setor ID': t.sector_id,
          'Projeto ID': t.event_id,
          'URL Comprovante': t.receipt_url
        }));
        const wsTx = XLSX.utils.json_to_sheet(txData);
        XLSX.utils.book_append_sheet(wb, wsTx, "Transações");
      }

      // Projetos e Itens
      if (allEvents && allEvents.length > 0) {
        const eventData = allEvents.map(e => ({
          'ID': e.id,
          'Nome': e.name,
          'Data': e.date,
          'Ano': e.year,
          'Tipo': e.type,
          'Setor ID': e.sector_id
        }));
        const wsEvents = XLSX.utils.json_to_sheet(eventData);
        XLSX.utils.book_append_sheet(wb, wsEvents, "Projetos");

        // Detalhes dos Projetos (Itens de Orçamento)
        const budgetItemsData: any[] = [];
        allEvents.forEach(e => {
          if (e.items && Array.isArray(e.items)) {
            e.items.forEach((item: BudgetItem) => {
              budgetItemsData.push({
                'Projeto': e.name,
                'Ano': e.year,
                'ID Item': item.id,
                'Descrição': item.description,
                'Setor': item.sector,
                'Tipo': item.type,
                'Categoria': item.category,
                'Planejado': item.plannedAmount,
                'Realizado': item.actualAmount,
                'Ano Anterior': item.lastYearAmount
              });
            });
          }
        });
        if (budgetItemsData.length > 0) {
          const wsItems = XLSX.utils.json_to_sheet(budgetItemsData);
          XLSX.utils.book_append_sheet(wb, wsItems, "Itens de Orçamento");
        }
      }

      // Regionais, Missões e Setores
      if (allRegionals) {
        const wsReg = XLSX.utils.json_to_sheet(allRegionals);
        XLSX.utils.book_append_sheet(wb, wsReg, "Regionais");
      }
      if (allMissions) {
        const wsMiss = XLSX.utils.json_to_sheet(allMissions);
        XLSX.utils.book_append_sheet(wb, wsMiss, "Missões");
      }
      if (allSectorsData) {
        const wsSect = XLSX.utils.json_to_sheet(allSectorsData);
        XLSX.utils.book_append_sheet(wb, wsSect, "Setores");
      }

      XLSX.writeFile(wb, "export_financeiro_po_shalom.xlsx");
      setToast({ message: "Exportação concluída!", type: "success" });
    } catch (error) {
      console.error("Erro ao exportar dados:", error);
      setToast({ message: "Erro ao exportar dados.", type: "error" });
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setIsAuthLoading(true);

    try {
      if (authMode === 'login') {
        const result = await login(email, password);
        if (!result.success) setAuthError(result.message);
      } else {
        const result = await register(email, password, name);
        if (result.success) {
          setToast({ message: "Cadastro realizado! Faça login.", type: "success" });
          setAuthMode('login');
        } else {
          setAuthError(result.message);
        }
      }
    } catch (err: any) {
      setAuthError(err.message);
    } finally {
      setIsAuthLoading(false);
    }
  };

  if (!isConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6 text-center">
        <div className="max-w-md bg-white p-10 rounded-[32px] shadow-xl border border-slate-100">
          <div className="w-16 h-16 bg-amber-500 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-xl shadow-amber-100">
            <Settings size={32} />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-4 tracking-tight">Configuração Necessária</h1>
          <p className="text-slate-500 mb-8 leading-relaxed">
            O aplicativo não está conectado ao Supabase. Você precisa adicionar as chaves de API no painel de <b>Secrets</b> (menu lateral):
          </p>
          <div className="text-left space-y-4 mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-100">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Passo 1</p>
              <p className="text-sm font-medium text-slate-700">Copie a <b>Project URL</b> e cole no Secret <code>VITE_SUPABASE_URL</code></p>
            </div>
            <div className="h-px bg-slate-200" />
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Passo 2</p>
              <p className="text-sm font-medium text-slate-700">Copie a <b>API Key (anon)</b> e cole no Secret <code>VITE_SUPABASE_ANON_KEY</code></p>
            </div>
          </div>
          <p className="text-xs text-indigo-600 font-semibold animate-pulse">
            Após adicionar, atualize a página.
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthReady || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center p-8 max-w-sm">
          <Loader2 className="animate-spin text-indigo-600 mx-auto mb-4" size={48} />
          <p className="text-slate-600 font-medium mb-2">Carregando ambiente seguro...</p>
          <p className="text-slate-400 text-sm">
            Se demorar muito, verifique as chaves de conexão no painel de Secrets.
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-10 rounded-[32px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.08)] border border-slate-100 max-w-md w-full"
        >
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center text-white mx-auto mb-6 shadow-xl shadow-indigo-100 rotate-3">
            <Wallet size={32} />
          </div>
          
          <h1 className="text-3xl font-display font-extrabold text-slate-900 mb-2 tracking-tight text-center">
            {authMode === 'login' ? 'Bem-vindo de volta' : 'Criar conta'}
          </h1>
          
          <p className="text-slate-500 mb-8 text-center px-4">
            {authMode === 'login' ? 'Acesse sua conta para gerenciar orçamentos.' : 'Cadastre-se para começar a usar o PO Shalom.'}
          </p>

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5 ml-1">Nome Completo</label>
                <div className="relative group">
                  <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                  <input 
                    type="text" 
                    required 
                    value={name || ''}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="João Silva"
                    className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border-2 border-slate-50 rounded-2xl focus:bg-white focus:border-indigo-600 focus:ring-4 focus:ring-indigo-50/50 transition-all outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5 ml-1">E-mail</label>
              <div className="relative group">
                <Globe className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                <input 
                  type="email" 
                  required 
                  value={email || ''}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="exemplo@igreja.org"
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border-2 border-slate-50 rounded-2xl focus:bg-white focus:border-indigo-600 focus:ring-4 focus:ring-indigo-50/50 transition-all outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5 ml-1">Senha</label>
              <div className="relative group">
                <Shield className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={18} />
                <input 
                  type="password" 
                  required 
                  value={password || ''}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-12 pr-4 py-3.5 bg-slate-50 border-2 border-slate-50 rounded-2xl focus:bg-white focus:border-indigo-600 focus:ring-4 focus:ring-indigo-50/50 transition-all outline-none"
                />
              </div>
            </div>

            {authError && (
              <div className="bg-rose-50 text-rose-600 p-4 rounded-2xl text-xs font-bold animate-shake border border-rose-100">
                <div className="flex gap-2">
                  <Shield size={16} className="shrink-0" />
                  <div>
                    <p>{authError}</p>
                    {authError.toLowerCase().includes('confirm') && (
                      <p className="mt-2 font-medium opacity-80 text-[10px]">
                        Dica: Verifique sua caixa de entrada ou desative "Confirm email" no painel do Supabase.
                      </p>
                    )}
                    {authError.includes('Invalid login credentials') && (
                      <p className="mt-2 font-medium opacity-80 text-[10px]">
                        Se você usava Google antes, você deve se **Cadastrar** primeiro para definir uma senha.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <button 
              type="submit"
              disabled={isAuthLoading}
              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-xl shadow-indigo-100 disabled:opacity-50 mt-2"
            >
              {isAuthLoading ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <>
                  {authMode === 'login' ? 'Entrar' : 'Cadastrar'}
                  <ChevronRight size={20} />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-50 text-center">
            <button 
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthError(null);
              }}
              className="text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors"
            >
              {authMode === 'login' ? 'Não tem uma conta? Cadastre-se' : 'Já tem uma conta? Faça login'}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const handleJoinSector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;

    setIsJoining(true);
    setJoinMessage(null);
    const result = await joinSector(joinCode);
    
    if (result.success) {
      setJoinMessage({ text: result.message, type: 'success' });
      setJoinCode('');
    } else {
      setJoinMessage({ text: result.message, type: 'error' });
    }
    setIsJoining(false);
    
    setTimeout(() => setJoinMessage(null), 5000);
  };

  const handleGenerateCashFlowAI = async () => {
    if (!selectedSectorId) return;
    const sectorName = availableSectors.find(s => s.id === selectedSectorId)?.name;
    if (!sectorName) return;

    setIsGeneratingCashFlow(true);
    try {
      const response = await fetch("/api/gemini/generate-cash-flow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ sectorName, selectedYear })
      });

      if (!response.ok) {
        throw new Error(`Erro na resposta do servidor: ${response.statusText}`);
      }

      const transactionsData = await response.json();
      
      for (const tx of transactionsData) {
        const { error } = await supabase.from('transactions').insert({
          ...tx,
          sector_id: selectedSectorId
        });
        if (error) throw error;
      }

      setToast({ message: "Fluxo de caixa gerado com sucesso!", type: "success" });
    } catch (error) {
      console.error("Erro ao gerar fluxo de caixa com IA:", error);
      setToast({ message: "Erro ao gerar fluxo de caixa. Tente novamente.", type: "error" });
    } finally {
      setIsGeneratingCashFlow(false);
    }
  };

  if (!isAdmin && !profile?.regionalId && (!profile?.allowedSectors || profile.allowedSectors.length === 0)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-10 rounded-[32px] shadow-2xl border border-slate-100 max-w-lg w-full text-center"
        >
          <div className="w-20 h-20 bg-indigo-600 rounded-3xl flex items-center justify-center text-white mx-auto mb-8 shadow-xl shadow-indigo-100 rotate-3">
            <Shield size={40} />
          </div>
          
          <h1 className="text-3xl font-display font-extrabold text-slate-900 mb-4 tracking-tight">
            Acesso Restrito
          </h1>
          
          <p className="text-slate-500 mb-10 leading-relaxed">
            Sua conta ainda não está vinculada a nenhum setor ou regional. 
            Por favor, insira abaixo o <strong>Código de Acesso</strong> fornecido pela sua coordenação para liberar o sistema.
          </p>

          <form onSubmit={handleJoinSector} className="space-y-4">
            <div className="relative group">
              <Plus className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
              <input 
                type="text" 
                required 
                placeholder="DIGITE SEU CÓDIGO AQUI"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="w-full pl-12 pr-4 py-4 bg-slate-50 border-2 border-slate-50 rounded-2xl focus:bg-white focus:border-indigo-600 focus:ring-4 focus:ring-indigo-50/50 transition-all outline-none text-center font-mono font-bold tracking-widest text-lg"
              />
            </div>

            {joinMessage && (
              <div className={cn(
                "p-4 rounded-2xl text-sm font-bold animate-shake border",
                joinMessage.type === 'success' ? "bg-emerald-50 text-emerald-600 border-emerald-100" : "bg-rose-50 text-rose-600 border-rose-100"
              )}>
                {joinMessage.text}
              </div>
            )}

            <button 
              type="submit"
              disabled={isJoining}
              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-[0.98] transition-all shadow-xl shadow-indigo-100 disabled:opacity-50"
            >
              {isJoining ? <Loader2 size={24} className="animate-spin" /> : 'Verificar Código'}
            </button>
          </form>

          <button 
            onClick={logout}
            className="mt-8 text-sm font-bold text-slate-400 hover:text-rose-600 transition-colors flex items-center gap-2 mx-auto"
          >
            <LogOut size={16} />
            Sair da Conta
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Overlay Menu */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="fixed top-20 left-8 bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 z-50 w-64 flex flex-col gap-2"
          >
            <NavItem 
              icon={<LayoutDashboard size={20} />} 
              label="Dashboard" 
              active={activeTab === 'dashboard'} 
              onClick={() => { setActiveTab('dashboard'); setSelectedEventId(null); setIsSidebarOpen(false); }}
              collapsed={false}
            />
            <NavItem 
              icon={<Calendar size={20} />} 
              label="Projetos" 
              active={activeTab === 'events'} 
              onClick={() => { setActiveTab('events'); setSelectedEventId(null); setIsSidebarOpen(false); }}
              collapsed={false}
            />
            <NavItem 
              icon={<History size={20} />} 
              label="Comparativo" 
              active={activeTab === 'comparison'} 
              onClick={() => { setActiveTab('comparison'); setSelectedEventId(null); setIsSidebarOpen(false); }}
              collapsed={false}
            />
            <NavItem 
              icon={<Wallet size={20} />} 
              label="Fluxo de Caixa" 
              active={activeTab === 'cash-flow'} 
              onClick={() => { setActiveTab('cash-flow'); setSelectedEventId(null); setIsSidebarOpen(false); }}
              collapsed={false}
            />

            {(isAdmin || isSuperAdmin || profile?.role === 'regional_coordinator' || profile?.role === 'mission_coordinator') && (
              <NavItem 
                icon={<Shield size={20} />} 
                label="Administração" 
                active={activeTab === 'admin'} 
                onClick={() => { setActiveTab('admin'); setSelectedEventId(null); setIsSidebarOpen(false); }}
                collapsed={false}
              />
            )}

            <NavItem 
              icon={<UserIcon size={20} />} 
              label="Meu Perfil" 
              active={activeTab === 'profile'} 
              onClick={() => { setActiveTab('profile'); setSelectedEventId(null); setIsSidebarOpen(false); }}
              collapsed={false}
            />

            <div className="h-px bg-slate-100 my-2" />

            <button 
              onClick={() => { exportAllToExcel(); setIsSidebarOpen(false); }}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-indigo-600 hover:bg-indigo-50 transition-all font-bold"
            >
              <Download size={20} />
              <span>Exportar Tudo (Excel)</span>
            </button>
            
            <div className="h-px bg-slate-100 my-2" />
            
            <button 
              onClick={logout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-rose-600 hover:bg-rose-50 transition-all font-medium"
            >
              <LogOut size={20} />
              <span>Sair</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Topbar Hierárquica */}
        <header className="bg-white border-b border-slate-200 px-8 py-4 flex flex-col gap-4 shrink-0 shadow-sm z-30">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="w-10 h-10 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all active:scale-95"
              >
                {isSidebarOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
              <h1 className="text-xl font-display font-bold text-slate-900 tracking-tight">Budget<span className="text-indigo-600">Pro</span></h1>
            </div>

            <div className="flex items-center gap-4">
              <form onSubmit={handleJoinSector} className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="Código de Acesso"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-xs font-mono focus:ring-2 focus:ring-indigo-500 outline-none w-40"
                />
                <button 
                  type="submit"
                  disabled={isJoining}
                  className="bg-indigo-600 text-white p-2 rounded-xl hover:bg-indigo-700 transition-colors disabled:opacity-50 shadow-lg shadow-indigo-100"
                >
                  {isJoining ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                </button>
              </form>
              
              <div className="flex items-center gap-3 pl-4 border-l border-slate-200">
                <div className="text-right hidden sm:block">
                  <p className="text-xs font-bold text-slate-900">{profile?.displayName}</p>
                  <p className="text-[10px] text-slate-500">{profile?.role}</p>
                </div>
                <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-100 border-2 border-white shadow-sm">
                  {profile?.photoURL ? (
                    <img src={profile?.photoURL} alt="User" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <UserIcon size={20} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 bg-slate-50 p-3 rounded-2xl border border-slate-100">
            {/* Regional Selection */}
            <div className="flex items-center gap-2">
              <Map size={16} className="text-indigo-500" />
              <select 
                value={selectedRegionalId || ''}
                onChange={(e) => {
                  setSelectedRegionalId(e.target.value);
                  setSelectedMissionId(null);
                  setSelectedSectorId(null);
                }}
                className="bg-transparent border-none text-xs font-bold text-slate-700 focus:ring-0 outline-none cursor-pointer"
              >
                <option value="">Regional...</option>
                {regionals.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>

            <ChevronRight size={14} className="text-slate-300" />

            {/* Mission Selection */}
            <div className="flex items-center gap-2">
              <Globe size={16} className="text-indigo-500" />
              <select 
                value={selectedMissionId || ''}
                onChange={(e) => {
                  setSelectedMissionId(e.target.value);
                  setSelectedSectorId(null);
                }}
                className="bg-transparent border-none text-xs font-bold text-slate-700 focus:ring-0 outline-none cursor-pointer"
                disabled={!selectedRegionalId}
              >
                <option value="">Missão...</option>
                {missions.filter(m => m.regionalId === selectedRegionalId).map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <ChevronRight size={14} className="text-slate-300" />

            {/* Sector Selection */}
            <div className="flex items-center gap-2">
              <LayoutGrid size={16} className="text-indigo-500" />
              <select 
                value={selectedSectorId || ''}
                onChange={(e) => setSelectedSectorId(e.target.value)}
                className="bg-transparent border-none text-xs font-bold text-slate-700 focus:ring-0 outline-none cursor-pointer"
                disabled={!selectedMissionId}
              >
                <option value="">Setor...</option>
                {availableSectors.filter(s => s.missionId === selectedMissionId).map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-y-auto p-8">
          <AnimatePresence mode="wait">
            {selectedEventId ? (
              <motion.div 
                key="event-detail"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="max-w-6xl mx-auto"
              >
                <button 
                  onClick={() => setSelectedEventId(null)}
                  className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 transition-colors mb-6 group"
                >
                  <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
                  Voltar para lista
                </button>

              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="px-3 py-1 bg-indigo-100 text-indigo-600 text-xs font-bold rounded-full uppercase tracking-wider">
                      {selectedEvent?.type}
                    </span>
                    <button 
                      onClick={() => setEditingEventDetails(selectedEvent || null)}
                      className="text-slate-400 hover:text-indigo-600 transition-colors"
                      title="Editar Detalhes"
                    >
                      <Edit2 size={16} />
                    </button>
                  </div>
                  <h2 className="text-4xl font-display font-bold text-slate-900 mb-2">{selectedEvent?.name}</h2>
                  
                  <div className="flex flex-wrap items-center gap-2 mt-4">
                    {eventInstances.map(instance => (
                      <button
                        key={instance.id}
                        onClick={() => setSelectedEventId(instance.id)}
                        className={cn(
                          "px-4 py-2 rounded-xl text-sm font-bold transition-all border",
                          selectedEventId === instance.id 
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-200" 
                            : "bg-white text-slate-600 border-slate-200 hover:border-indigo-300"
                        )}
                      >
                        {instance.year}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        const nextYear = Math.max(...events.filter(e => e.name === selectedEvent!.name).map(e => e.year)) + 1;
                        setIsAddingYear({ open: true, eventName: selectedEvent!.name, defaultYear: nextYear });
                      }}
                      className="w-10 h-10 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-400 hover:border-indigo-500 hover:text-indigo-600 transition-all"
                      title="Adicionar Ano"
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <div className="flex bg-slate-100 p-1 rounded-xl">
                    <button 
                      onClick={() => setComparisonMode('actual-vs-last-actual')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        comparisonMode === 'actual-vs-last-actual' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      Realizado vs Ano Ant.
                    </button>
                    <button 
                      onClick={() => setComparisonMode('planned-vs-last-planned')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        comparisonMode === 'planned-vs-last-planned' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      Planejado vs Ano Ant.
                    </button>
                    <button 
                      onClick={() => setComparisonMode('actual-vs-planned')}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                        comparisonMode === 'actual-vs-planned' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                      )}
                    >
                      Realizado vs Planejado
                    </button>
                  </div>
                  <button 
                    onClick={handleSuggestWithAI}
                    disabled={isSuggesting}
                    className="flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl hover:bg-indigo-100 transition-colors text-sm font-bold disabled:opacity-50"
                  >
                    {isSuggesting ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                    IA
                  </button>
                  <button 
                    onClick={() => handleAddItem(selectedEventId, 'revenue')}
                    className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700 transition-colors text-sm font-medium"
                  >
                    <Plus size={18} /> Receita
                  </button>
                  <button 
                    onClick={() => handleAddItem(selectedEventId, 'expense')}
                    className="flex items-center gap-2 bg-rose-600 text-white px-4 py-2 rounded-xl hover:bg-rose-700 transition-colors text-sm font-medium"
                  >
                    <Plus size={18} /> Despesa
                  </button>
                  <button 
                    onClick={() => selectedEvent && setConfirmDelete({ open: true, id: selectedEvent.id, name: selectedEvent.name })}
                    className="flex items-center justify-center w-10 h-10 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <p className="text-sm text-slate-500 mb-1">Receita Realizada</p>
                  <p className="text-2xl font-bold text-emerald-600">
                    {formatCurrency(eventSummary?.revenueActual || 0)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Planejado: {formatCurrency(eventSummary?.revenuePlanned || 0)}</p>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <p className="text-sm text-slate-500 mb-1">Despesa Realizada</p>
                  <p className="text-2xl font-bold text-rose-600">
                    {formatCurrency(eventSummary?.expenseActual || 0)}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Planejado: {formatCurrency(eventSummary?.expensePlanned || 0)}</p>
                </div>
                <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                  <p className="text-sm text-slate-500 mb-1">Saldo do Evento</p>
                  <p className="text-2xl font-bold text-indigo-600">
                    {formatCurrency((eventSummary?.revenueActual || 0) - (eventSummary?.expenseActual || 0))}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Planejado: {formatCurrency((eventSummary?.revenuePlanned || 0) - (eventSummary?.expensePlanned || 0))}</p>
                </div>
              </div>

              {/* Tabela de Itens */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Descrição</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Tipo</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Setor</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Base</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Previsto</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Realizado</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Diferença %</th>
                        <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedEvent?.items.map(item => {
                        const lastYearEvent = events.find(e => e.name === selectedEvent.name && e.year === selectedEvent.year - 1);
                        const lastYearItem = lastYearEvent?.items.find(i => i.description === item.description);
                        
                        let targetVal = 0;
                        let baseVal = 0;

                        if (comparisonMode === 'actual-vs-last-actual') {
                          targetVal = item.actualAmount;
                          baseVal = lastYearItem ? lastYearItem.actualAmount : item.lastYearAmount;
                        } else if (comparisonMode === 'planned-vs-last-planned') {
                          targetVal = item.plannedAmount;
                          baseVal = lastYearItem ? lastYearItem.plannedAmount : 0;
                        } else {
                          targetVal = item.actualAmount;
                          baseVal = item.plannedAmount;
                        }

                        const diff = calculatePercentageChange(targetVal, baseVal);

                        return (
                          <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-6 py-4">
                              <input 
                                type="text" 
                                value={item.description || ''}
                                onChange={(e) => handleUpdateItem(selectedEventId, item.id, { description: e.target.value })}
                                disabled={!canEdit}
                                className={cn(
                                  "bg-transparent border-none focus:ring-0 w-full font-medium text-slate-700",
                                  !canEdit && "cursor-not-allowed opacity-70"
                                )}
                              />
                            </td>
                            <td className="px-6 py-4">
                              <select 
                                value={item.category || ''}
                                onChange={(e) => handleUpdateItem(selectedEventId, item.id, { category: e.target.value as any })}
                                disabled={!canEdit}
                                className={cn(
                                  "bg-slate-100 border-none rounded-lg text-xs font-medium text-slate-600 py-1 px-2 focus:ring-2 focus:ring-indigo-500",
                                  !canEdit && "cursor-not-allowed opacity-70"
                                )}
                              >
                                <option value="receita">Receita</option>
                                <option value="venda">Venda</option>
                                <option value="custo">Custo</option>
                                <option value="despesa">Despesa</option>
                              </select>
                            </td>
                            <td className="px-6 py-4">
                              <select 
                                value={item.sector || ''}
                                onChange={(e) => handleUpdateItem(selectedEventId, item.id, { sector: e.target.value })}
                                disabled={!canEdit}
                                className={cn(
                                  "bg-slate-100 border-none rounded-lg text-xs font-medium text-slate-600 py-1 px-2 focus:ring-2 focus:ring-indigo-500",
                                  !canEdit && "cursor-not-allowed opacity-70"
                                )}
                              >
                                {localSectors.map(s => <option key={s} value={s}>{s}</option>)}
                              </select>
                            </td>
                            <td className="px-6 py-4">
                              <div className="text-slate-500 text-sm">{formatCurrency(baseVal)}</div>
                            </td>
                            <td className="px-6 py-4">
                              <input 
                                type="number" 
                                value={item.plannedAmount || 0}
                                onChange={(e) => handleUpdateItem(selectedEventId, item.id, { plannedAmount: Number(e.target.value) })}
                                disabled={!canEdit}
                                className={cn(
                                  "bg-transparent border-none focus:ring-0 w-24 font-bold text-slate-900",
                                  !canEdit && "cursor-not-allowed opacity-70"
                                )}
                              />
                            </td>
                            <td className="px-6 py-4">
                              <input 
                                type="number" 
                                value={item.actualAmount || 0}
                                onChange={(e) => handleUpdateItem(selectedEventId, item.id, { actualAmount: Number(e.target.value) })}
                                disabled={!canEdit}
                                className={cn(
                                  "bg-transparent border-none focus:ring-0 w-24 font-bold",
                                  item.type === 'revenue' ? "text-emerald-600" : "text-rose-600",
                                  !canEdit && "cursor-not-allowed opacity-70"
                                )}
                              />
                            </td>
                            <td className="px-6 py-4">
                              <div className={cn(
                                "flex items-center gap-1 text-xs font-bold",
                                item.type === 'revenue' 
                                  ? (diff >= 0 ? "text-emerald-500" : "text-rose-500")
                                  : (diff <= 0 ? "text-emerald-500" : "text-rose-500")
                              )}>
                                {diff > 0 ? <ArrowUpRight size={14} /> : diff < 0 ? <ArrowDownRight size={14} /> : null}
                                {Math.abs(diff).toFixed(1)}%
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              {canEdit && (
                                <button 
                                  onClick={() => handleDeleteItem(selectedEventId, item.id)}
                                  className="text-slate-300 hover:text-rose-600 transition-colors"
                                >
                                  <Trash2 size={18} />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'cash-flow' ? (
            <motion.div key="cash-flow" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <CashFlowView 
                transactions={filteredTransactions} 
                events={filteredEvents}
                onGenerateAI={handleGenerateCashFlowAI}
                isGeneratingAI={isGeneratingCashFlow}
                canEdit={canEdit}
                onAddTransaction={async (tx) => {
                  if (!selectedSectorId) {
                    setToast({ message: 'Por favor, selecione um setor antes de adicionar uma transação.', type: 'error' });
                    return;
                  }

                  const sectorName = availableSectors.find(s => s.id === selectedSectorId)?.name || '';

                  // OPTIMISTIC UPDATE
                  const tempId = Math.random().toString(36).substr(2, 9);
                  const optimisticTx: Transaction = {
                    ...tx,
                    id: tempId,
                    sectorId: selectedSectorId
                  };
                  setTransactions(prev => [optimisticTx, ...prev]);

                  // Also optimistically link to event if needed
                  if (tx.eventId) {
                    setEvents(prev => prev.map(ev => {
                      if (ev.id === tx.eventId) {
                        const newItem: BudgetItem = {
                          id: tempId + '_item',
                          description: tx.description,
                          sector: sectorName,
                          type: tx.type === 'entrada' ? 'revenue' : 'expense',
                          category: tx.type === 'entrada' ? 'receita' : 'despesa',
                          plannedAmount: 0,
                          actualAmount: tx.amount,
                          lastYearAmount: 0
                        };
                        return { ...ev, items: [...ev.items, newItem] };
                      }
                      return ev;
                    }));
                  }

                  try {
                    const { data: insertedData, error } = await supabase.from('transactions').insert({
                      date: tx.date,
                      description: tx.description,
                      amount: tx.amount,
                      type: tx.type,
                      account: tx.account,
                      sector_id: selectedSectorId,
                      event_id: tx.eventId || null,
                      receipt_url: tx.receiptUrl || null
                    }).select();

                    if (error) throw error;

                    // LINK TO EVENT IF NEEDED
                    if (tx.eventId) {
                      const relatedEvent = events.find(e => e.id === tx.eventId);
                      if (relatedEvent) {
                        const newItem: BudgetItem = {
                          id: Math.random().toString(36).substr(2, 9),
                          description: tx.description,
                          sector: sectorName,
                          type: tx.type === 'entrada' ? 'revenue' : 'expense',
                          category: tx.type === 'entrada' ? 'receita' : 'despesa',
                          plannedAmount: 0,
                          actualAmount: tx.amount,
                          lastYearAmount: 0
                        };
                        const updatedItems = [...relatedEvent.items, newItem];
                        await supabase.from('events').update({ items: updatedItems }).eq('id', tx.eventId);
                      }
                    }

                    // Replace optimistic item with real data
                    if (insertedData && insertedData[0]) {
                      setTransactions(prev => prev.map(t => t.id === tempId ? {
                        ...optimisticTx,
                        id: insertedData[0].id
                      } : t));
                    }
                  } catch (err) { 
                    console.error("Erro ao adicionar transação:", err);
                    setToast({ message: 'Erro ao salvar transação. Sincronizando...', type: 'error' });
                    await fetchData(); // Rollback/Sync
                  }
                }}
                onDeleteTransaction={async (id) => {
                  // OPTIMISTIC
                  const deletedTx = transactions.find(t => t.id === id);
                  setTransactions(prev => prev.filter(t => t.id !== id));

                  try { 
                    const { error } = await supabase.from('transactions').delete().eq('id', id);
                    if (error) throw error;
                    
                    // If it was linked to an event, we might want to remove it from event.items too
                    // But deleting an item from event.items is complex because we don't know which one it is exactly
                    // unless we store the transaction ID in the BudgetItem.
                    // For now, let's just sync if it was an event transaction.
                    if (deletedTx?.eventId) {
                      await fetchData();
                    }
                  }
                  catch (err) { 
                    console.error("Erro ao excluir transação:", err); 
                    await fetchData();
                  }
                }}
                onUpdateTransaction={async (id, updates) => {
                  try {
                    const mappedUpdates: any = { ...updates };
                    if (updates.eventId !== undefined) {
                      mappedUpdates.event_id = updates.eventId;
                      delete mappedUpdates.eventId;
                    }
                    if (updates.receiptUrl !== undefined) {
                      mappedUpdates.receipt_url = updates.receiptUrl;
                      delete mappedUpdates.receiptUrl;
                    }
                    const { error } = await supabase.from('transactions').update(mappedUpdates).eq('id', id);
                    if (error) throw error;
                    await fetchData();
                  } catch (err) { console.error("Erro ao atualizar transação:", err); }
                }}
              />
            </motion.div>
          ) : activeTab === 'dashboard' ? (
            <motion.div key="dashboard" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-4xl font-display font-bold text-slate-900 mb-2">Dashboard</h2>
                  <p className="text-slate-500">
                    Visão geral do orçamento de {
                      selectedSectorId ? availableSectors.find(s => s.id === selectedSectorId)?.name : 
                      selectedMissionId ? missions.find(m => m.id === selectedMissionId)?.name :
                      selectedRegionalId ? regionals.find(r => r.id === selectedRegionalId)?.name :
                      "Todos os Setores"
                    } em {selectedYear === -1 ? "Todos os Anos" : selectedYear}.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {selectedSectorId && (
                    <button 
                      onClick={handleGenerateSectorData}
                      disabled={isGeneratingData}
                      className="flex items-center gap-2 bg-indigo-50 text-indigo-600 px-4 py-2 rounded-xl hover:bg-indigo-100 transition-colors text-sm font-bold disabled:opacity-50"
                    >
                      {isGeneratingData ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                      Gerar Dados com IA
                    </button>
                  )}
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm">
                    <Calendar size={16} className="text-slate-400" />
                    <select value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))} className="bg-transparent border-none text-sm font-bold text-slate-700 focus:ring-0 outline-none cursor-pointer">
                      {allAvailableYears.map(year => <option key={year} value={year}>{year === -1 ? "Todos os Anos" : year}</option>)}
                    </select>
                    {canManage && selectedYear !== -1 && (
                      <button 
                        onClick={handleDeleteYear}
                        disabled={isDeletingYear}
                        className="ml-1 text-slate-300 hover:text-rose-600 transition-colors disabled:opacity-50"
                        title="Excluir este ano"
                      >
                        {isDeletingYear ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
                <StatCard title="Receitas" value={globalSummary.totalRevenueOnly} planned={globalSummary.totalRevenuePlanned} icon={<TrendingUp className="text-emerald-600" />} color="emerald" type="revenue" />
                <StatCard title="Vendas" value={globalSummary.totalSalesOnly} planned={globalSummary.totalSalesPlanned} icon={<TrendingUp className="text-blue-600" />} color="indigo" type="revenue" />
                <StatCard title="Custos" value={globalSummary.totalCostsOnly} planned={globalSummary.totalCostsPlanned} icon={<TrendingDown className="text-amber-600" />} color="amber" type="expense" />
                <StatCard title="Despesas" value={globalSummary.totalExpensesOnly} planned={globalSummary.totalExpensesPlanned} icon={<TrendingDown className="text-rose-600" />} color="rose" type="expense" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
                <StatCard title="Saldo Líquido Total" value={globalSummary.netActual} planned={globalSummary.netPlanned} icon={<DollarSign className="text-indigo-600" />} color="indigo" type="revenue" subtitle="Total Geral (Receitas + Vendas - Custos - Despesas)" />
                <StatCard title="Vs. Ano Passado (Despesas)" value={globalSummary.totalActualExpense} planned={globalSummary.totalLastYearExpense} icon={<BarChart3 className="text-slate-600" />} color="amber" isComparison type="expense" subtitle="Comparação de gastos totais" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
                  <h3 className="text-xl font-display font-bold mb-6 flex items-center gap-2"><BarChart3 size={20} className="text-indigo-600" /> Receita vs Despesa</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                        <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                        <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend iconType="circle" />
                        <Bar dataKey="Receita" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Despesa" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
                  <h3 className="text-xl font-display font-bold mb-6 flex items-center gap-2"><PieChartIcon size={20} className="text-indigo-600" /> Gastos por Setor</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={sectorData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                          {sectorData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                        <Legend verticalAlign="bottom" height={36} iconType="circle" />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'events' ? (
            <motion.div key="events" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-4xl font-display font-bold text-slate-900 mb-2">Projetos</h2>
                  <p className="text-slate-500">Gerencie o orçamento de eventos e setores de {availableSectors.find(s => s.id === selectedSectorId)?.name}.</p>
                </div>
                <div className="flex items-center gap-4">
                  {canManage && (
                    <button onClick={() => setIsCreatingEvent(true)} className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 font-bold">
                      <Plus size={20} /> Novo Projeto
                    </button>
                  )}
                </div>
              </header>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredEventsForList.map((event, idx) => {
                  const revenue = event.items.filter(i => i.type === 'revenue').reduce((sum, i) => sum + i.actualAmount, 0);
                  const expense = event.items.filter(i => i.type === 'expense').reduce((sum, i) => sum + i.actualAmount, 0);
                  const plannedExp = event.items.filter(i => i.type === 'expense').reduce((sum, i) => sum + i.plannedAmount, 0);
                  const progress = (expense / (plannedExp || 1)) * 100;
                  return (
                    <motion.div key={event.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.05 }} onClick={() => setSelectedEventId(event.id)} className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm hover:shadow-xl hover:border-indigo-200 transition-all cursor-pointer group">
                      <div className="flex justify-between items-start mb-6">
                        <div className="flex items-center gap-3">
                          <div className={cn("w-12 h-12 rounded-2xl flex items-center justify-center", event.type === 'Evento' ? "bg-indigo-50 text-indigo-600" : "bg-amber-50 text-amber-600")}>
                            {event.type === 'Evento' ? <Calendar size={24} /> : <Church size={24} />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{event.type}</p>
                              {!selectedSectorId && (
                                <span className="text-[8px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded uppercase font-bold">
                                  {availableSectors.find(s => s.id === event.sectorId)?.name || 'S/N'}
                                </span>
                              )}
                            </div>
                            <h4 className="text-xl font-display font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{event.name}</h4>
                          </div>
                        </div>
                        <ChevronRight size={20} className="text-slate-300 group-hover:text-indigo-600 transition-colors" />
                      </div>
                      <div className="grid grid-cols-2 gap-4 mb-6">
                        <div><p className="text-xs text-slate-400 mb-1">Receita</p><p className="font-bold text-emerald-600">{formatCurrency(revenue)}</p></div>
                        <div><p className="text-xs text-slate-400 mb-1">Despesa</p><p className="font-bold text-rose-600">{formatCurrency(expense)}</p></div>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={cn("h-full transition-all duration-500", progress > 100 ? "bg-rose-500" : "bg-indigo-600")} style={{ width: `${Math.min(progress, 100)}%` }} />
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          ) : activeTab === 'comparison' ? (
            <motion.div key="comparison" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
              <ComparisonView events={events} sectors={localSectors} />
            </motion.div>
          ) : activeTab === 'admin' ? (
            <motion.div key="admin" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
              <AdminPanel onToast={setToast} />
            </motion.div>
          ) : activeTab === 'profile' ? (
            <motion.div key="profile" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="max-w-7xl mx-auto">
              <ProfileView />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {/* Modals */}
        <AnimatePresence>
          {toast && (
            <motion.div 
              initial={{ opacity: 0, y: 50, scale: 0.9 }} 
              animate={{ opacity: 1, y: 0, scale: 1 }} 
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              onAnimationComplete={() => setTimeout(() => setToast(null), 3000)}
              className={cn(
                "fixed bottom-8 left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl shadow-xl z-[100] flex items-center gap-3 font-bold text-white",
                toast.type === 'success' ? "bg-emerald-500" : toast.type === 'error' ? "bg-rose-500" : "bg-indigo-500"
              )}
            >
              {toast.type === 'success' ? <CheckCircle2 size={20} /> : <Sparkles size={20} />}
              {toast.message}
            </motion.div>
          )}

          {confirmDelete?.open && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl">
                <h3 className="text-xl font-display font-bold mb-4">Confirmar Exclusão</h3>
                <p className="text-slate-500 mb-8">Deseja realmente excluir o projeto <span className="font-bold text-slate-900">{confirmDelete.name}</span>? Esta ação não pode ser desfeita.</p>
                <div className="flex gap-3">
                  <button onClick={() => setConfirmDelete(null)} className="flex-1 px-4 py-3 bg-slate-100 text-slate-600 rounded-xl font-bold hover:bg-slate-200 transition-colors">Cancelar</button>
                  <button onClick={() => handleDeleteEvent(confirmDelete.id)} className="flex-1 px-4 py-3 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-colors">Excluir</button>
                </div>
              </motion.div>
            </div>
          )}

          {isAddingYear.open && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-2xl font-display font-bold">Adicionar Ano</h3>
                  <button onClick={() => setIsAddingYear({ ...isAddingYear, open: false })} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
                </div>
                <div className="mb-6">
                  <p className="text-slate-500 text-sm">Criar uma nova instância do projeto <span className="font-bold text-slate-900">{isAddingYear.eventName}</span> para um novo exercício fiscal.</p>
                </div>
                <form 
                  onSubmit={(e) => { 
                    e.preventDefault(); 
                    const formData = new FormData(e.currentTarget);
                    const yearValue = Number(formData.get('new-year'));
                    handleAddYearToEvent(isAddingYear.eventName, yearValue);
                  }} 
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Qual o ano?</label>
                    <input name="new-year" type="number" defaultValue={isAddingYear.defaultYear} required className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 text-lg font-bold" />
                  </div>
                  <button type="submit" className="w-full bg-indigo-600 text-white py-4 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 flex items-center justify-center gap-2">
                    <Save size={20} /> Confirmar Novo Ano
                  </button>
                </form>
              </motion.div>
            </div>
          )}

          {isCreatingEvent && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-2xl font-display font-bold">Novo Projeto</h3>
                  <button onClick={() => setIsCreatingEvent(false)} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
                </div>
                <form onSubmit={handleCreateEvent} className="space-y-4">
                  <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome</label><input name="name" required className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data</label><input name="date" type="date" className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                    <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Ano(s)</label><input name="year" type="text" defaultValue={new Date().getFullYear()} required className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                  </div>
                  <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tipo</label><select name="type" value={newEventType} onChange={(e) => setNewEventType(e.target.value as EventType)} className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500"><option value="Evento">Evento</option><option value="Setor">Setor</option></select></div>
                  <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors mt-4">Criar Projeto</button>
                </form>
              </motion.div>
            </div>
          )}
          {editingEventDetails && (
            <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-2xl font-display font-bold">Editar Detalhes</h3>
                  <button onClick={() => setEditingEventDetails(null)} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
                </div>
                <form onSubmit={(e) => { e.preventDefault(); editingEventDetails && handleUpdateEventDetails(editingEventDetails); }} className="space-y-4">
                  <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome</label><input value={editingEventDetails.name || ''} onChange={e => setEditingEventDetails({ ...editingEventDetails, name: e.target.value })} required className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Data</label><input type="date" value={editingEventDetails.date || ''} onChange={e => setEditingEventDetails({ ...editingEventDetails, date: e.target.value })} className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                    <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Ano</label><input type="number" value={editingEventDetails.year || 0} onChange={e => setEditingEventDetails({ ...editingEventDetails, year: Number(e.target.value) })} required className="w-full px-4 py-2 bg-slate-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500" /></div>
                  </div>
                  <button type="submit" className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors mt-4">Salvar Alterações</button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function NavItem({ icon, label, active, onClick, collapsed }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void, collapsed: boolean }) {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
        active ? "bg-indigo-600 text-white shadow-lg shadow-indigo-100" : "text-slate-500 hover:bg-slate-50 hover:text-indigo-600",
        collapsed && "justify-center px-0"
      )}
    >
      <div className={cn("shrink-0 transition-transform", !active && "group-hover:scale-110")}>
        {icon}
      </div>
      {!collapsed && <span className="font-bold text-sm">{label}</span>}
      {collapsed && (
        <div className="absolute left-full ml-2 px-2 py-1 bg-slate-900 text-white text-[10px] rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity whitespace-nowrap z-50">
          {label}
        </div>
      )}
    </button>
  );
}

function StatCard({ title, value, planned, icon, color, isComparison = false, subtitle, type = 'revenue' }: { 
  title: string; 
  value: number; 
  planned: number; 
  icon: React.ReactNode;
  color: 'emerald' | 'rose' | 'indigo' | 'amber';
  isComparison?: boolean;
  subtitle?: string;
  type?: 'revenue' | 'expense';
}) {
  const diff = calculatePercentageChange(value, planned);
  const isPositive = diff >= 0;
  const getStatusColor = () => {
    if (type === 'revenue') {
      // For revenues/sales: increase or meeting meta is good (green)
      return diff >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600";
    }
    // For expenses/costs: increase is bad (red), decrease or meeting meta is good (green)
    return diff > 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600";
  };
  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
      <div className="flex justify-between items-start mb-4">
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", color === 'emerald' ? "bg-emerald-50" : color === 'rose' ? "bg-rose-50" : color === 'indigo' ? "bg-indigo-50" : "bg-amber-50")}>{icon}</div>
        <div className={cn("flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full", getStatusColor())}>
          {isPositive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
          {Math.abs(diff).toFixed(1)}%
        </div>
      </div>
      <p className="text-sm text-slate-500 mb-1">{title}</p>
      <p className="text-2xl font-bold text-slate-900">{formatCurrency(value)}</p>
      {subtitle && <p className="text-[10px] text-slate-400 mt-1">{subtitle}</p>}
      <p className="text-xs text-slate-400 mt-2">{isComparison ? "Base: Ano Anterior" : `Meta: ${formatCurrency(planned)}`}</p>
    </div>
  );
}
