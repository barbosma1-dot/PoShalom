export interface AccessCode {
  id: string; // O próprio código (ex: "MISS-123")
  type: 'regional' | 'mission' | 'sector';
  targetId: string; // ID da Regional, Missão ou Setor
  usageLimit: number;
  usedCount: number;
  createdBy: string;
  createdAt: string;
}

export interface Regional {
  id: string;
  name: string;
}

export interface Mission {
  id: string;
  regionalId: string;
  name: string;
}

export type AreaAcesso = 'financeiro' | 'apostolico' | 'formativo' | 'missionario';

export interface Sector {
  id: string;
  missionId: string;
  name: string;
  description?: string;
  area?: AreaAcesso | null;
}

export type UserRole = 'admin' | 'regional_coordinator' | 'mission_coordinator' | 'sector_coordinator' | 'user';

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  phoneNumber?: string;
  photoURL?: string;
  role: UserRole;
  regionalId?: string;
  missionId?: string;
  allowedSectors: string[];
  /** Restrição de área (null = sem restrição). Definida só por admin via po_apply_funcao_nivel. */
  area?: AreaAcesso | null;
}

export type AccountType = 'Banco' | 'Dinheiro';
export type TransactionType = 'entrada' | 'saída';
export type ItemCategory = 'receita' | 'venda' | 'custo' | 'despesa';
export type EventType = 'Evento' | 'Setor';

export interface BudgetItem {
  id: string;
  description: string;
  sector: string;
  type: 'revenue' | 'expense';
  category: ItemCategory;
  plannedAmount: number;
  actualAmount: number;
  lastYearAmount: number;
}

export interface Event {
  id: string;
  sectorId: string;
  name: string;
  date: string;
  year: number;
  type: EventType;
  items: BudgetItem[];
}

export interface Transaction {
  id: string;
  sectorId: string;
  date: string;
  description: string;
  amount: number;
  type: TransactionType;
  account: AccountType;
  receiptUrl?: string;
  eventId?: string;
}

export interface BudgetSummary {
  totalPlannedRevenue: number;
  totalActualRevenue: number;
  totalPlannedExpense: number;
  totalActualExpense: number;
  totalLastYearExpense: number;
  netPlanned: number;
  netActual: number;
}
