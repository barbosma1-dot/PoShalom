import * as React from 'react';
import { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let firestoreError = null;
      try {
        if (this.state.error?.message) {
          firestoreError = JSON.parse(this.state.error.message);
        }
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl border border-slate-200 p-8 text-center">
            <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <AlertTriangle size={32} />
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900 mb-2">Ops! Algo deu errado</h1>
            <p className="text-slate-500 mb-6">
              Ocorreu um erro inesperado. Tente recarregar a página ou entre em contato com o suporte.
            </p>

            {firestoreError && (
              <div className="bg-slate-900 text-slate-300 p-4 rounded-xl text-left text-xs font-mono mb-6 overflow-auto max-h-40">
                <p className="text-rose-400 font-bold mb-1">Erro de Permissão:</p>
                <p>Operação: {firestoreError.operationType}</p>
                <p>Caminho: {firestoreError.path}</p>
                <p>Usuário: {firestoreError.authInfo?.email || 'Não autenticado'}</p>
              </div>
            )}

            {!firestoreError && this.state.error && (
              <div className="bg-slate-100 text-slate-600 p-4 rounded-xl text-left text-xs font-mono mb-6 overflow-auto max-h-40">
                {this.state.error.toString()}
              </div>
            )}

            <button
              onClick={() => window.location.reload()}
              className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100"
            >
              <RefreshCw size={20} />
              Recarregar Aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
