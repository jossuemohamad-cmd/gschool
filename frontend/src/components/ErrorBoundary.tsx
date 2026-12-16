import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { apiFetch } from '../lib/api';
import { SystemErrorScreen } from './SystemErrorScreen';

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
        <SystemErrorScreen
          kind="UNEXPECTED"
          onRetry={() => this.setState({ hasError: false })}
        />
      );
    }

    return this.props.children;
  }
}
