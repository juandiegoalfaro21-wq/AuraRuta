import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Ha ocurrido un error inesperado en AuraRuta.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AuraRuta ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6 bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="liquid-glass-strong max-w-md w-full rounded-3xl p-6 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <TriangleAlert className="w-6 h-6" />
            </div>
            <h1 className="font-display text-xl font-bold">Algo no salió como esperábamos</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed break-words">
              {this.state.message.slice(0, 220)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-3d btn-3d-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Recargar AuraRuta
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
