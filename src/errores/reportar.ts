/**
 * Reporte de errores del front a POST /api/errores (panel superadmin > Errores).
 * Se instala una vez en main.tsx: errores de JavaScript, promesas sin catch y
 * los que atrapa el ErrorBoundary. No reporta errores de red esperables
 * (4xx de la API): esos los muestra cada pantalla.
 */
import { API_BASE, getTenantSlug } from '../tenant/store';

const enviados = new Map<string, number>();
const VENTANA = 60_000;

export function reportarError(e: unknown, extra?: Record<string, unknown>) {
  try {
    const err = e instanceof Error ? e : new Error(typeof e === 'string' ? e : JSON.stringify(e));
    const mensaje = `${err.name && err.name !== 'Error' ? `${err.name}: ` : ''}${err.message || 'Error sin mensaje'}`.slice(0, 1000);
    // El mismo error no se manda más de una vez por minuto
    const ahora = Date.now();
    if ((enviados.get(mensaje) || 0) > ahora - VENTANA) return;
    enviados.set(mensaje, ahora);
    const token = localStorage.getItem('token');
    const slug = getTenantSlug();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token && !window.location.pathname.startsWith('/superadmin')) headers.Authorization = `Bearer ${token}`;
    if (slug) headers['X-Tenant'] = slug;
    void fetch(`${API_BASE}/errores`, {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        mensaje,
        stack: err.stack?.slice(0, 8000),
        ruta: window.location.pathname + window.location.search,
        extra: { ...extra, version: import.meta.env.VITE_COMMIT || null, ancho: window.innerWidth },
      }),
    }).catch(() => { /* sin conexión: no hay a quién avisar */ });
  } catch {
    // reportar nunca puede romper la app
  }
}

let instalado = false;
export function instalarReporteDeErrores() {
  if (instalado || import.meta.env.MODE === 'test') return;
  instalado = true;
  window.addEventListener('error', (ev) => {
    // Errores de carga de recursos (img/script) no traen error: se ignoran
    if (ev.error) reportarError(ev.error, { tipo: 'onerror' });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason as { isAxiosError?: boolean; response?: { status?: number } } | undefined;
    // Respuestas 4xx de la API que alguna pantalla no atrapó: no son bugs del front
    if (r?.isAxiosError && r.response?.status && r.response.status < 500) return;
    reportarError(ev.reason, { tipo: 'unhandledrejection' });
  });
}
