/** Si una pantalla tira un error al dibujarse, muestra un aviso en vez de dejar la página en blanco. */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportarError } from './reportar';

export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportarError(error, { tipo: 'render', componentes: info.componentStack?.slice(0, 2000) });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md w-full bg-white rounded-xl border border-gray-200 p-6 text-center space-y-4">
          <h1 className="text-lg font-semibold text-gray-900">Algo salió mal en esta pantalla</h1>
          <p className="text-sm text-gray-600">Ya nos llegó el aviso del error. Recargá la página para seguir trabajando; si se repite, escribinos.</p>
          <button onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
            Recargar
          </button>
        </div>
      </div>
    );
  }
}
