import { Sector, Event, Transaction } from './types';

export const SECTORS: string[] = [
  'Logística',
  'Marketing',
  'Produção',
  'Equipe',
  'Local',
  'Buffet',
  'Tecnologia',
  'Outros'
];

export const INITIAL_EVENTS: Event[] = Array.from({ length: 10 }, (_, i) => ({
  id: `event-${i + 1}`,
  sectorId: 'initial-sector',
  name: `Evento ${i + 1}`,
  date: new Date(2026, i, 15).toISOString().split('T')[0],
  year: 2026,
  type: 'Evento',
  items: [
    {
      id: `item-${i}-1`,
      description: 'Patrocínio Master',
      sector: 'Marketing',
      type: 'revenue',
      category: 'receita',
      plannedAmount: 50000,
      actualAmount: 45000,
      lastYearAmount: 40000
    },
    {
      id: `item-${i}-2`,
      description: 'Aluguel do Espaço',
      sector: 'Local',
      type: 'expense',
      category: 'custo',
      plannedAmount: 15000,
      actualAmount: 16000,
      lastYearAmount: 14000
    },
    {
      id: `item-${i}-3`,
      description: 'Buffet e Bebidas',
      sector: 'Buffet',
      type: 'expense',
      category: 'despesa',
      plannedAmount: 10000,
      actualAmount: 9500,
      lastYearAmount: 8500
    }
  ]
}));

export const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-1',
    sectorId: 'initial-sector',
    date: '2026-01-01',
    description: 'Saldo Inicial Banco',
    amount: 100000,
    type: 'entrada',
    account: 'Banco'
  },
  {
    id: 'tx-2',
    sectorId: 'initial-sector',
    date: '2026-01-05',
    description: 'Pagamento Fornecedor Evento 1',
    amount: 5000,
    type: 'saída',
    account: 'Banco',
    eventId: 'event-1'
  },
  {
    id: 'tx-3',
    sectorId: 'initial-sector',
    date: '2026-01-10',
    description: 'Venda de Ingressos Dinheiro',
    amount: 2000,
    type: 'entrada',
    account: 'Dinheiro',
    eventId: 'event-1'
  }
];
