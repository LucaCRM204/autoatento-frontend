/**
 * Configuración del CRM según el rubro del tenant (GET /api/public/tenant -> crm).
 *
 * El backend arma la config efectiva = plantilla del rubro (concesionaria,
 * inmobiliaria, consultorio, comercio, servicios) + lo que el dueño cambió en
 * Configuración. Acá se vuelca en los objetos `estados`, `fuentes` y `roles`
 * que usa CRM.tsx (se mutan en el lugar antes del primer render, así el CRM
 * no cambia su forma de leerlos).
 *
 * Los colores vienen con nombre (azul, verde, ...) y se traducen a clases de
 * Tailwind. Ojo: en tailwind.config.js "blue" es el acento de la marca, por
 * eso "azul" usa sky.
 */

export type ColorNombre =
  | 'gris' | 'azul' | 'celeste' | 'turquesa' | 'verde' | 'lima' | 'amarillo' | 'ambar'
  | 'naranja' | 'rojo' | 'rosa' | 'violeta' | 'indigo' | 'marron' | 'negro';

export type TipoEtapa = 'abierta' | 'ganada' | 'perdida' | 'invalida' | 'bloqueada';
export type TipoCampo = 'texto' | 'texto_largo' | 'numero' | 'moneda' | 'fecha' | 'select' | 'si_no' | 'telefono' | 'email';

export interface Etapa { key: string; label: string; color: ColorNombre | string; tipo: TipoEtapa }
export interface Campo {
  key: string; label: string; tipo: TipoCampo;
  columna?: 'modelo' | 'formaPago' | 'infoUsado' | 'entrega' | 'marca';
  opciones?: string[]; requerido?: boolean; en_lista?: boolean; placeholder?: string;
}
export interface Etiqueta { key: string; label: string; color: ColorNombre | string; icono?: string }
export interface Fuente { key: string; label: string; color: ColorNombre | string; icono?: string }
export interface Plantilla { key: string; nombre: string; emoji?: string; texto: string }
export interface Vocabulario {
  lead: string; leads: string; item: string; item_plural: string;
  venta: string; ventas: string; cliente: string;
}

export interface CrmConfig {
  rubro: string;
  rubro_nombre: string;
  negocio?: string;
  vocabulario: Vocabulario;
  roles: Record<string, string>;
  etapas: Etapa[];
  campos: Campo[];
  etiquetas: Etiqueta[];
  fuentes: Fuente[];
  plantillas: Plantilla[];
  prompt_bot?: string;
  prompt_agente?: string;
  personalizado?: string[];
}

/** Fondo fuerte (badges de estado y fuente, texto blanco). */
export const COLOR_FUERTE: Record<string, string> = {
  gris: 'bg-gray-500',
  azul: 'bg-sky-600',
  celeste: 'bg-sky-400',
  turquesa: 'bg-teal-500',
  verde: 'bg-green-600',
  lima: 'bg-lime-500',
  amarillo: 'bg-yellow-500',
  ambar: 'bg-amber-500',
  naranja: 'bg-orange-500',
  rojo: 'bg-red-500',
  rosa: 'bg-pink-500',
  violeta: 'bg-purple-500',
  indigo: 'bg-indigo-500',
  marron: 'bg-amber-800',
  negro: 'bg-gray-900',
};

/** Chip suave (etiquetas caliente/tibio/frío). */
export const COLOR_SUAVE: Record<string, string> = {
  gris: 'bg-gray-100 text-gray-700 border-gray-300',
  azul: 'bg-sky-50 text-sky-700 border-sky-200',
  celeste: 'bg-sky-50 text-sky-600 border-sky-200',
  turquesa: 'bg-teal-50 text-teal-700 border-teal-200',
  verde: 'bg-green-50 text-green-700 border-green-200',
  lima: 'bg-lime-50 text-lime-700 border-lime-200',
  amarillo: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  ambar: 'bg-amber-50 text-amber-700 border-amber-200',
  naranja: 'bg-orange-50 text-orange-700 border-orange-200',
  rojo: 'bg-red-50 text-red-700 border-red-200',
  rosa: 'bg-pink-50 text-pink-700 border-pink-200',
  violeta: 'bg-purple-50 text-purple-700 border-purple-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  marron: 'bg-amber-100 text-amber-900 border-amber-300',
  negro: 'bg-gray-800 text-white border-gray-800',
};

export const colorFuerte = (c?: string) => COLOR_FUERTE[c || ''] || (c?.startsWith('bg-') ? c : 'bg-gray-500');
export const colorSuave = (c?: string) => COLOR_SUAVE[c || ''] || COLOR_SUAVE.gris;

// ─── Objetos que usa CRM.tsx (valores por defecto = concesionaria) ───

export const roles: Record<string, string> = {
  owner: 'Dueño',
  director: 'Admin',
  gerente: 'Gerente',
  supervisor: 'Supervisor',
  vendedor: 'Vendedor',
};

export const estados: Record<string, { label: string; color: string; tipo?: TipoEtapa }> = {
  nuevo: { label: 'Nuevo', color: 'bg-sky-600', tipo: 'abierta' },
  contactado: { label: 'Contactado', color: 'bg-yellow-500', tipo: 'abierta' },
  interesado: { label: 'Interesado', color: 'bg-orange-500', tipo: 'abierta' },
  negociacion: { label: 'Negociación', color: 'bg-purple-500', tipo: 'abierta' },
  vendido: { label: 'Vendido', color: 'bg-green-600', tipo: 'ganada' },
  perdido: { label: 'Perdido', color: 'bg-red-500', tipo: 'perdida' },
  numero_invalido: { label: 'Número inválido', color: 'bg-gray-500', tipo: 'invalida' },
  no_contesta_1: { label: 'No contesta 1', color: 'bg-amber-500', tipo: 'abierta' },
  no_contesta_2: { label: 'No contesta 2', color: 'bg-orange-600', tipo: 'abierta' },
  no_contesta_3: { label: 'No contesta 3', color: 'bg-red-600', tipo: 'abierta' },
  rellamado: { label: 'Rellamado', color: 'bg-orange-600', tipo: 'abierta' },
  // Estado protegido: solo owner/director/gerente pueden modificarlo (ver backend)
  rechazado_supervisor: { label: 'Rechazado por Supervisor', color: 'bg-red-700', tipo: 'bloqueada' },
};

/** Etapa de tipo "ganada" del rubro (Vendido, Operación cerrada, Turno concretado...). */
export const esGanada = (estado?: string | null): boolean => !!estado && estados[estado]?.tipo === 'ganada';

export const fuentes: Record<string, { label: string; color: string; icon: string }> = {
  community: { label: 'Community', color: 'bg-green-600', icon: '💬' },
  Emanuel: { label: 'Emanuel', color: 'bg-violet-500', icon: '👤' },
  fast_lead: { label: 'Fast Lead', color: 'bg-amber-500', icon: '⚡' },
  otro: { label: 'Otro', color: 'bg-gray-400', icon: '❓' },
};

const VOCAB_DEFAULT: Vocabulario = {
  lead: 'Lead', leads: 'Leads', item: 'Modelo', item_plural: 'Modelos',
  venta: 'Venta', ventas: 'Ventas', cliente: 'Cliente',
};

let crmActual: CrmConfig | null = null;

function reemplazar<T>(obj: Record<string, T>, nuevo: Record<string, T>) {
  for (const k of Object.keys(obj)) delete obj[k];
  Object.assign(obj, nuevo);
}

/** Vuelca la config del tenant en estados / fuentes / roles. */
export function aplicarCrm(crm?: CrmConfig | null) {
  if (!crm) return;
  crmActual = crm;
  if (crm.etapas?.length) {
    const e: typeof estados = {};
    for (const et of crm.etapas) e[et.key] = { label: et.label, color: colorFuerte(et.color), tipo: et.tipo };
    reemplazar(estados, e);
  }
  if (crm.fuentes?.length) {
    // Las fuentes viejas que ya no están en la config (ej. una planilla de
    // Google Sheets) se siguen mostrando con su nombre: ver usos con "|| lead.fuente".
    const f: typeof fuentes = {};
    for (const fu of crm.fuentes) f[fu.key] = { label: fu.label, color: colorFuerte(fu.color), icon: fu.icono || '•' };
    reemplazar(fuentes, f);
  }
  if (crm.roles) reemplazar(roles, { ...roles, ...crm.roles });
}

export function crm(): CrmConfig | null {
  return crmActual;
}

/** Textos del rubro: v('item') -> "Modelo" / "Propiedad" / "Tratamiento"... */
export function v(k: keyof Vocabulario): string {
  return crmActual?.vocabulario?.[k] || VOCAB_DEFAULT[k];
}

export function rubro(): string {
  return crmActual?.rubro || 'concesionaria';
}

/** Campos del rubro que no usan columnas propias (van a leads.campos). */
export function camposExtra(): Campo[] {
  return (crmActual?.campos || []).filter((c) => !c.columna);
}

/** Campo del rubro que usa una columna (modelo, formaPago...), o undefined si el rubro no lo usa. */
export function campoColumna(columna: NonNullable<Campo['columna']>): Campo | undefined {
  return (crmActual?.campos || []).find((c) => c.columna === columna);
}

export function etiquetas(): Etiqueta[] {
  return crmActual?.etiquetas || [];
}

export function etiqueta(key?: string | null): Etiqueta | undefined {
  return key ? etiquetas().find((t) => t.key === key) : undefined;
}

/** Plantillas de WhatsApp con {{nombre}} {{item}} {{vendedor}} {{empresa}} ya reemplazados. */
export function completarPlantilla(texto: string, vars: Record<string, string | undefined>): string {
  return String(texto || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/** Valor legible de un campo personalizado. */
export function valorCampo(c: Campo, val: unknown): string {
  if (val === undefined || val === null || val === '') return '';
  if (c.tipo === 'si_no') return val === true || val === 1 || val === '1' || val === 'true' ? 'Sí' : 'No';
  if (c.tipo === 'moneda' && typeof val === 'number') return `$ ${val.toLocaleString('es-AR')}`;
  if (c.tipo === 'fecha') return String(val).replace('T', ' ');
  return String(val);
}

/** leads.campos llega como JSON (objeto o string). */
export function parseCampos(v: unknown): Record<string, unknown> | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'object') return v as Record<string, unknown>;
  try { return JSON.parse(String(v)); } catch { return null; }
}
