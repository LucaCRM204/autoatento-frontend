/** Cliente del panel superadmin: /api/superadmin/*, con su propio token (no el de un CRM). */
import { useEffect, useState } from 'react';
import axios, { AxiosError } from 'axios';
import { API_BASE } from '../tenant/store';

const TOKEN_KEY = 'aa_superadmin_token';
export const EVENTO_SALIR = 'pymeatenta:superadmin-salir';

export const sa = axios.create({ baseURL: `${API_BASE}/superadmin`, timeout: 120000 });

sa.interceptors.request.use((config) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

sa.interceptors.response.use(
  (r) => r,
  (e: AxiosError) => {
    if (e.response?.status === 401 && !String(e.config?.url).includes('/login')) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event(EVENTO_SALIR));
    }
    return Promise.reject(e);
  },
);

export const sesion = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Mensaje de error legible de una respuesta del backend. */
export function errorDe(e: unknown): string {
  const ax = e as AxiosError<{ error?: string }>;
  return ax?.response?.data?.error || ax?.message || 'Error inesperado';
}

// ---------- config del panel (subdominios) ----------
export interface ConfigPanel {
  /** BASE_DOMAIN del backend (ej. pymeatenta.com.ar), o null si no está configurado. */
  base_domain: string | null;
  slugs_reservados: string[];
  /** Plantillas de rubro (concesionaria, inmobiliaria, consultorio, comercio, servicios). */
  rubros?: { key: string; nombre: string; descripcion: string }[];
  rubro_default?: string;
  planes?: string[];
  /** Módulos sugeridos por rubro (ej. presupuestos solo en concesionarias). */
  modulos_por_rubro?: Record<string, Record<string, boolean>>;
  /** Productos: crm, bot, pack, atiendex. */
  productos?: string[];
  /** Rubros de Atiendex (plantillas de servicios: barbería, consultorio, estética...). */
  rubros_agenda?: { key: string; nombre: string; es_salud: boolean }[];
}

let configCache: Promise<ConfigPanel> | null = null;

export function useConfigPanel(): ConfigPanel | null {
  const [cfg, setCfg] = useState<ConfigPanel | null>(null);
  useEffect(() => {
    configCache ??= sa.get('/config').then((r) => r.data as ConfigPanel);
    configCache.then(setCfg).catch(() => { configCache = null; });
  }, []);
  return cfg;
}

/** Mismas reglas que el backend (tenancy/subdominios.js): el slug va como subdominio. */
export function problemaSlug(slug: string, reservados: string[] = []): string | null {
  if (!slug) return null;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/.test(slug)) {
    return 'Solo minúsculas, números y guiones (máx. 60), sin guion al principio ni al final';
  }
  if (slug.includes('--')) return 'No puede tener dos guiones seguidos';
  if (reservados.includes(slug)) return `"${slug}" está reservado para Sando Call`;
  return null;
}

// ---------- tipos ----------
export const MODULOS: { key: string; nombre: string; ayuda: string }[] = [
  { key: 'agente_ia', nombre: 'Agente IA', ayuda: 'Bandeja del agente y seguimiento automático' },
  { key: 'whatsapp_bot', nombre: 'Bot de WhatsApp', ayuda: 'Admin del bot y webhook de leads del bot' },
  { key: 'chat_whatsapp', nombre: 'Chat de WhatsApp', ayuda: 'Mini chat por lead dentro del CRM' },
  { key: 'presupuestos', nombre: 'Presupuestos', ayuda: 'Presupuesto en PDF desde un lead' },
  { key: 'metas', nombre: 'Metas', ayuda: 'Gestión de metas por vendedor' },
  { key: 'ranking', nombre: 'Ranking', ayuda: 'Ranking de vendedores' },
  { key: 'analytics', nombre: 'Análisis diario', ayuda: 'Reportes para dirección' },
  { key: 'asignar_tareas', nombre: 'Asignar tareas', ayuda: 'Tareas de supervisores a vendedores' },
  { key: 'crm_ventas', nombre: 'Embudo de ventas', ayuda: 'Leads, embudo, metas y ranking (apagado en las cuentas solo Atiendex)' },
  { key: 'agenda', nombre: 'Agenda de turnos (Atiendex)', ayuda: 'Agenda, recepcionista de turnos, recordatorios y lista de espera' },
];

/** Productos que se venden (cada tenant tiene uno). */
export const PRODUCTOS: Record<string, string> = { crm: 'CRM', bot: 'Bot', pack: 'Pack', atiendex: 'Atiendex' };

export const SECRETOS: { key: string; nombre: string; ayuda: string }[] = [
  { key: 'wa_bot_key', nombre: 'Key del bot de WhatsApp', ayuda: 'AGENT_BOT_KEY del .env del bot' },
  { key: 'openai_api_key', nombre: 'API key de OpenAI', ayuda: 'Opcional: si falta usa la global' },
  { key: 'anthropic_api_key', nombre: 'API key de Anthropic', ayuda: 'Opcional' },
  { key: 'agent_mcp_key', nombre: 'Key del MCP', ayuda: 'Para conectar agentes externos a /api/t/<slug>/mcp' },
];

/** Config del tenant (JSON en la base de control). Puede traer claves extra del rubro. */
export interface TenantConfig {
  timezone?: string | null;
  pais?: string | null;
  prefijo_telefonico?: string | null;
  moneda?: string | null;
  marcas?: string[] | null;
  marca_default?: string | null;
  wa_bot_url?: string | null;
  dist_excluidos?: number[] | string | null;
  sheet_fuentes?: Record<string, string> | null;
  ia_tope_usd?: number | string | null;
  [clave: string]: unknown;
}

export interface Tenant {
  id: number;
  slug: string;
  nombre: string;
  estado: 'activo' | 'suspendido' | 'baja';
  plan: 'bot' | 'crm' | 'pack' | 'esencial' | 'pro' | 'arm' | 'atx_solo' | 'atx_equipo' | 'atx_centro';
  /** Producto: crm, bot, pack o atiendex (Atiendex = agenda de turnos con marca propia). */
  producto?: 'crm' | 'bot' | 'pack' | 'atiendex';
  dominios: string[];
  /** https://<slug>.<BASE_DOMAIN>, o null si el backend no tiene BASE_DOMAIN. */
  url: string | null;
  /** Rubro efectivo (config.rubro o concesionaria). */
  rubro?: string;
  modulos: Record<string, boolean>;
  branding: { nombre?: string; logo_url?: string; favicon_url?: string; color_primario?: string };
  config: TenantConfig;
  secretos: Record<string, boolean | string[]>;
  base: string;
  created_at: string;
  updated_at: string;
  uso_mes?: { usuarios_activos: number; leads_ingresados: number } | null;
}

export interface EventoAuditoria {
  id: number;
  accion: string;
  actor_email: string | null;
  tenant_id: number | null;
  slug: string | null;
  detalle: unknown;
  ip: string | null;
  created_at: string;
}
