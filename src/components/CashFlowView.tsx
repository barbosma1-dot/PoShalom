import React, { useState } from 'react';
import { 
  Plus, 
  Download, 
  FileText, 
  Search, 
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  Building2,
  Paperclip,
  Trash2,
  X,
  Camera,
  Sparkles
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Transaction, Event, AccountType, TransactionType } from '../types';
import { cn, formatCurrency } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import DocumentScanner from './DocumentScanner';

interface ScanResult {
  pdfBlob: Blob;
  fileName: string;
  aiData?: {
    description?: string;
    amount?: number;
    date?: string;
    type?: 'entrada' | 'saída';
  };
}

interface CashFlowViewProps {
  transactions: Transaction[];
  events: Event[];
  onAddTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onUpdateTransaction?: (id: string, updates: Partial<Transaction>) => void;
  onGenerateAI?: () => void;
  isGeneratingAI?: boolean;
  canEdit?: boolean;
}

export default function CashFlowView({ 
  transactions, 
  events, 
  onAddTransaction, 
  onDeleteTransaction, 
  onUpdateTransaction,
  onGenerateAI,
  isGeneratingAI,
  canEdit = true
}: CashFlowViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAccount, setFilterAccount] = useState<AccountType | 'Todos'>('Todos');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [activeTxId, setActiveTxId] = useState<string | null>(null);
  
  // New transaction form state
  const [newTx, setNewTx] = useState<Partial<Transaction>>({
    date: new Date().toISOString().split('T')[0],
    description: '',
    amount: 0,
    type: 'saída',
    account: 'Banco',
    eventId: ''
  });

  const filteredTransactions = transactions.filter(tx => {
    const matchesSearch = tx.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesAccount = filterAccount === 'Todos' || tx.account === filterAccount;
    return matchesSearch && matchesAccount;
  }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const bankBalance = transactions
    .filter(tx => tx.account === 'Banco')
    .reduce((acc, tx) => tx.type === 'entrada' ? acc + tx.amount : acc - tx.amount, 0);

  const cashBalance = transactions
    .filter(tx => tx.account === 'Dinheiro')
    .reduce((acc, tx) => tx.type === 'entrada' ? acc + tx.amount : acc - tx.amount, 0);

  const exportToExcel = () => {
    const data = filteredTransactions.map(tx => ({
      Data: tx.date,
      Descrição: tx.description,
      Valor: tx.amount,
      Tipo: tx.type === 'entrada' ? 'Entrada' : 'Saída',
      Conta: tx.account,
      Evento: events.find(e => e.id === tx.eventId)?.name || 'N/A',
      Comprovante: tx.receiptUrl || 'N/A'
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Fluxo de Caixa");
    XLSX.writeFile(wb, "fluxo_de_caixa.xlsx");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTx.description || !newTx.amount) return;

    onAddTransaction({
      id: Math.random().toString(36).substr(2, 9),
      sectorId: '', // Will be set by parent
      date: newTx.date!,
      description: newTx.description!,
      amount: Number(newTx.amount),
      type: newTx.type as TransactionType,
      account: newTx.account as AccountType,
      eventId: newTx.eventId || undefined,
      receiptUrl: newTx.receiptUrl
    });

    setIsModalOpen(false);
    setNewTx({
      date: new Date().toISOString().split('T')[0],
      description: '',
      amount: 0,
      type: 'saída',
      account: 'Banco',
      eventId: ''
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, txId: string) => {
    const file = e.target.files?.[0];
    if (file && onUpdateTransaction) {
      const fakeUrl = URL.createObjectURL(file);
      onUpdateTransaction(txId, { receiptUrl: fakeUrl });
    }
  };

  const handleScanComplete = (result: ScanResult) => {
    const { pdfBlob, aiData } = result;
    const pdfUrl = URL.createObjectURL(pdfBlob);

    if (activeTxId && onUpdateTransaction) {
      // Updating existing transaction
      onUpdateTransaction(activeTxId, { receiptUrl: pdfUrl });
      setIsScannerOpen(false);
      setActiveTxId(null);
    } else {
      // New transaction from scan
      setNewTx({
        ...newTx,
        description: aiData?.description || '',
        amount: aiData?.amount || 0,
        date: aiData?.date || new Date().toISOString().split('T')[0],
        type: aiData?.type || 'saída',
        receiptUrl: pdfUrl
      });
      setIsScannerOpen(false);
      setIsModalOpen(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <header className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <h2 className="text-4xl font-display font-bold text-slate-900 mb-2">Fluxo de Caixa</h2>
          <p className="text-slate-500">Gestão de entradas, saídas e saldos de banco e dinheiro.</p>
        </div>
        <div className="flex gap-3">
          {canEdit && (
            <>
              <button 
                onClick={onGenerateAI}
                disabled={isGeneratingAI}
                className="flex items-center gap-1.5 bg-indigo-50 text-indigo-600 px-2 py-1 rounded-lg hover:bg-indigo-100 transition-colors text-[10px] font-bold shadow-sm disabled:opacity-50"
              >
                {isGeneratingAI ? <Sparkles size={12} className="animate-spin" /> : <Sparkles size={12} />}
                Gerar com IA
              </button>
              <button 
                onClick={() => setIsScannerOpen(true)}
                className="flex items-center gap-2 bg-white border border-indigo-200 text-indigo-600 px-4 py-2 rounded-xl hover:bg-indigo-50 transition-colors text-sm font-bold shadow-sm"
              >
                <Sparkles size={18} /> Digitalizar com IA
              </button>
            </>
          )}
          <button 
            onClick={exportToExcel}
            className="flex items-center gap-2 bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-xl hover:bg-slate-50 transition-colors text-sm font-medium shadow-sm"
          >
            <Download size={18} /> Exportar Excel
          </button>
          {canEdit && (
            <button 
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-xl hover:bg-indigo-700 transition-colors text-sm font-medium shadow-sm"
            >
              <Plus size={18} /> Nova Transação
            </button>
          )}
        </div>
      </header>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-xl font-display font-bold text-slate-900">Nova Transação</h3>
                <div className="flex items-center gap-2">
                  {!newTx.receiptUrl && (
                    <button 
                      type="button"
                      onClick={() => { setIsModalOpen(false); setIsScannerOpen(true); }}
                      className="text-indigo-600 hover:text-indigo-700 p-2 rounded-lg hover:bg-indigo-50 transition-colors"
                      title="Digitalizar com IA"
                    >
                      <Sparkles size={20} />
                    </button>
                  )}
                  <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                    <X size={24} />
                  </button>
                </div>
              </div>
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Data</label>
                    <input 
                      type="date" 
                      required
                      value={newTx.date || ''}
                      onChange={e => setNewTx({...newTx, date: e.target.value})}
                      className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Valor</label>
                    <input 
                      type="number" 
                      required
                      placeholder="0.00"
                      value={newTx.amount || ''}
                      onChange={e => setNewTx({...newTx, amount: Number(e.target.value)})}
                      className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Descrição</label>
                  <input 
                    type="text" 
                    required
                    placeholder="Ex: Aluguel de som"
                    value={newTx.description || ''}
                    onChange={e => setNewTx({...newTx, description: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Tipo</label>
                    <select 
                      value={newTx.type || 'saída'}
                      onChange={e => setNewTx({...newTx, type: e.target.value as TransactionType})}
                      className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="saída">Saída</option>
                      <option value="entrada">Entrada</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase">Conta</label>
                    <select 
                      value={newTx.account || 'Banco'}
                      onChange={e => setNewTx({...newTx, account: e.target.value as AccountType})}
                      className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="Banco">Banco</option>
                      <option value="Dinheiro">Dinheiro</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-500 uppercase">Evento Vinculado</label>
                  <select 
                    value={newTx.eventId || ''}
                    onChange={e => setNewTx({...newTx, eventId: e.target.value})}
                    className="w-full bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Nenhum</option>
                    {events.map(e => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>
                </div>

                {newTx.receiptUrl && (
                  <div className="bg-indigo-50 p-3 rounded-xl flex items-center justify-between border border-indigo-100">
                    <div className="flex items-center gap-2 text-indigo-700">
                      <FileText size={18} />
                      <span className="text-xs font-bold">Documento Digitalizado com IA</span>
                    </div>
                    <button 
                      type="button"
                      onClick={() => setNewTx({...newTx, receiptUrl: undefined})}
                      className="text-indigo-400 hover:text-indigo-600"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <button 
                  type="submit"
                  className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200 mt-4"
                >
                  Salvar Transação
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isScannerOpen && (
          <DocumentScanner 
            onScan={handleScanComplete}
            onClose={() => { setIsScannerOpen(false); setActiveTxId(null); }}
          />
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
              <Building2 size={20} />
            </div>
            <p className="text-sm font-medium text-slate-500">Saldo Banco</p>
          </div>
          <p className="text-3xl font-bold text-slate-900">{formatCurrency(bankBalance)}</p>
        </div>
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center">
              <Wallet size={20} />
            </div>
            <p className="text-sm font-medium text-slate-500">Saldo Dinheiro</p>
          </div>
          <p className="text-3xl font-bold text-slate-900">{formatCurrency(cashBalance)}</p>
        </div>
        <div className="bg-slate-900 p-6 rounded-3xl text-white shadow-lg">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-white/10 text-white rounded-xl flex items-center justify-center">
              <TrendingUp size={20} />
            </div>
            <p className="text-sm font-medium text-slate-400">Saldo Total</p>
          </div>
          <p className="text-3xl font-bold">{formatCurrency(bankBalance + cashBalance)}</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Buscar transações..."
              value={searchTerm || ''}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex gap-2">
            {(['Todos', 'Banco', 'Dinheiro'] as const).map((acc) => (
              <button
                key={acc}
                onClick={() => setFilterAccount(acc)}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold transition-all",
                  filterAccount === acc ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                )}
              >
                {acc}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Data</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Descrição</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Conta</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Evento</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Valor</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Doc</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTransactions.map(tx => (
                <tr key={tx.id} className="hover:bg-slate-50/50 transition-colors">
                  <td className="px-6 py-4 text-sm text-slate-500">{tx.date}</td>
                  <td className="px-6 py-4">
                    <p className="text-sm font-medium text-slate-900">{tx.description}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider",
                      tx.account === 'Banco' ? "bg-blue-50 text-blue-600" : "bg-amber-50 text-amber-600"
                    )}>
                      {tx.account}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-xs text-slate-500">
                      {events.find(e => e.id === tx.eventId)?.name || '-'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className={cn(
                      "text-sm font-bold",
                      tx.type === 'entrada' ? "text-emerald-600" : "text-rose-600"
                    )}>
                      {tx.type === 'entrada' ? '+' : '-'} {formatCurrency(tx.amount)}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {tx.receiptUrl ? (
                        <a href={tx.receiptUrl} target="_blank" rel="noreferrer" className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1">
                          <FileText size={18} />
                          <span className="text-[10px] font-bold uppercase">Ver</span>
                        </a>
                      ) : canEdit ? (
                        <div className="flex items-center gap-3">
                          <label className="cursor-pointer text-slate-400 hover:text-indigo-600 transition-colors" title="Anexar Arquivo">
                            <Paperclip size={18} />
                            <input 
                              type="file" 
                              className="hidden" 
                              onChange={(e) => handleFileUpload(e, tx.id)}
                            />
                          </label>
                          <button 
                            onClick={() => { setActiveTxId(tx.id); setIsScannerOpen(true); }}
                            className="text-slate-400 hover:text-indigo-600 transition-colors"
                            title="Digitalizar Documento"
                          >
                            <Camera size={18} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-slate-300 italic text-[10px]">Sem anexo</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {canEdit && (
                      <button 
                        onClick={() => onDeleteTransaction(tx.id)}
                        className="text-slate-300 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
