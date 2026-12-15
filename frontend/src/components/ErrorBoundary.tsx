import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { apiFetch } from '../lib/api';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const stack = [error.stack, info.componentStack].filter(Boolean).join('\n\n');
    void apiFetch('/system/errors/report', {
      method: 'POST',
      body: JSON.stringify({
        message: error.message || 'Erro inesperado de interface',
        stackTrace: stack.slice(0, 4000),
        path: window.location.pathname + window.location.search,
        statusCode: 0,
      }),
    }).catch(() => {
      // Silencioso para o utilizador final
    });
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center shadow-sm space-y-4">
            <h1 className="text-lg font-bold text-slate-900">
              Ocorreu um problema inesperado
            </h1>
            <p className="text-sm text-slate-600">
              O incidente foi registado automaticamente para análise da Administração Holding.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-[#082147] hover:bg-[#051630] text-white text-sm font-semibold transition-colors"
            >
              Recarregar Página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
