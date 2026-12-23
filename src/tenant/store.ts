import type { CrmConfig } from './crm';
/**
 * Tenant actual, accesible fuera de React (axios, fetch, socket).
 * Lo completa TenantProvider al cargar la app con GET /api/public/tenant.
 */

export type Modulo =
  | 'agente_ia' | 'whatsapp_bot' | 'chat_whatsapp' | 'presupuestos' | 'metas'
  | 'ranking' | 'analytics' | 'asignar_tareas' | 'agenda' | 'crm_ventas' | 'llamador' | 'scoring' | 'multi_marca' | 'motos';

/** Producto contratado: CRM, bot, pack (CRM + bot) o Atiendex (agenda de turnos + recepcionista). */
export type Producto = 'crm' | 'bot' | 'pack' | 'atiendex';

export interface TenantInfo {
  slug: string;
  nombre: string;
  estado: 'activo' | 'suspendido' | 'baja';
  branding: {
    nombre: string;
    logo_url?: string;
    favicon_url?: string;
    color_primario?: string;
  };
  producto?: Producto;
  modulos: Record<Modulo, boolean>;
  config: {
    timezone?: string;
    pais?: string;
    prefijo_telefonico?: string;
    moneda?: string;
    wa_bot_url?: string;
    marcas?: string[];
    marca_default?: string;
  };
  /** Config del CRM según el rubro (etapas, campos, etiquetas, fuentes, textos). */
  crm?: CrmConfig;
}

/** URL del backend con /api al final (VITE_API_URL). */
export const API_BASE: string = (import.meta.env.VITE_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');

/** Raíz del backend (para Socket.io, que no va bajo /api). */
export const BACKEND_ROOT: string = API_BASE.replace(/\/api$/, '');

export const DEFAULT_COLOR = '#0057FF';

let actual: TenantInfo | null = null;

/** El logo subido viene como ruta del backend (/api/public/imagen/...): se completa con la URL del API. */
export function urlRecurso(u?: string): string | undefined {
  if (!u) return u;
  return u.startsWith('/api/') ? `${BACKEND_ROOT}${u}` : u;
}

export function setTenant(t: TenantInfo | null) {
  if (t?.branding) {
    t.branding.logo_url = urlRecurso(t.branding.logo_url);
    t.branding.favicon_url = urlRecurso(t.branding.favicon_url);
  }
  actual = t;
}

export function getTenant(): TenantInfo | null {
  return actual;
}

export function getTenantSlug(): string | null {
  return actual?.slug ?? null;
}

/** Headers para fetch directos: token + tenant. */
export function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { ...extra };
  const token = localStorage.getItem('token');
  if (token) h.Authorization = `Bearer ${token}`;
  const slug = getTenantSlug();
  if (slug) h['X-Tenant'] = slug;
  return h;
}

/** URL completa de una ruta del backend: apiUrl('/calls') -> https://.../api/calls */
export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

/** Avisos globales: la app escucha estos eventos (ver TenantContext). */
export const EVENTO_SUSPENDIDO = 'pymeatenta:tenant-suspendido';
export function avisarSuspendido(mensaje?: string) {
  window.dispatchEvent(new CustomEvent(EVENTO_SUSPENDIDO, { detail: { mensaje } }));
}
