/**
 * Roles y permisos editables por CRM (GET /api/roles, /api/auth/me).
 * El front NUNCA compara nombres de rol: pregunta por permisos (módulo + acción), por el alcance
 * del rol (propios / equipo / todos), por si recibe leads y, solo para el dueño, por el id fijo 1.
 * Esconder un botón es comodidad: el backend valida cada permiso igual.
 */
import { api } from './api';

export const OWNER_ID = 1;
export type Alcance = 'propios' | 'equipo' | 'todos';
export type Permisos = Record<string, string[]>;

export type RolInfo = {
  id: number;
  nombre: string;
  color: string;
  orden: number;
  activo: boolean;
  depende_de: number | null;
  alcance: Alcance;
  recibe_leads: boolean;
  sistema?: boolean;
  permisos?: Permisos;
  usuarios?: number;
  usuarios_activos?: number;
};

export type ModuloPermiso = { key: string; nombre: string; acciones: string[] };
export type Catalogo = { modulos: ModuloPermiso[]; acciones: string[]; alcances: Alcance[]; ayuda: Record<string, string> };

/** Lo mínimo de un usuario para decidir permisos. */
export type ConRol = {
  id?: number;
  role_id?: number | null;
  rol_nombre?: string | null;
  rol_color?: string | null;
  rol_alcance?: string | null;
  alcance?: string | null;
  recibe_leads?: boolean | number | null;
  permisos?: Permisos | null;
  rol?: { id: number | null; nombre: string; color: string } | null;
};

let lista: RolInfo[] = [];
const oyentes = new Set<() => void>();

export function setRoles(l: RolInfo[]) {
  lista = [...l].sort((a, b) => a.orden - b.orden || a.id - b.id);
  oyentes.forEach((f) => f());
}
export function onRoles(f: () => void) {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}
export const todosLosRoles = () => lista;
export const rolesActivos = () => lista.filter((r) => r.activo);
export const rolPorId = (id?: number | null) => (id == null ? undefined : lista.find((r) => r.id === Number(id)));

export async function cargarRoles(): Promise<{ roles: RolInfo[]; catalogo?: Catalogo }> {
  const r = await api.get('/roles');
  setRoles(r.data.roles || []);
  return { roles: r.data.roles || [], catalogo: r.data.catalogo };
}

export const esOwner = (u?: ConRol | null) => Number(u?.role_id) === OWNER_ID;

export function puede(u: ConRol | null | undefined, modulo: string, accion = 'ver'): boolean {
  if (!u) return false;
  if (esOwner(u)) return true;
  return !!u.permisos?.[modulo]?.includes(accion);
}

export function alcanceDe(u?: ConRol | null): Alcance {
  if (!u) return 'propios';
  if (esOwner(u)) return 'todos';
  const a = u.alcance || u.rol_alcance || rolPorId(u.role_id)?.alcance;
  return a === 'todos' || a === 'equipo' ? a : 'propios';
}
export const veTodo = (u?: ConRol | null) => alcanceDe(u) === 'todos';
export const veEquipo = (u?: ConRol | null) => alcanceDe(u) === 'equipo';
export const soloPropios = (u?: ConRol | null) => alcanceDe(u) === 'propios';

/** ¿El rol del usuario recibe leads en el reparto automático? */
export function recibeLeads(u?: ConRol | null): boolean {
  if (!u) return false;
  const r = rolPorId(u.role_id);
  if (r) return !!r.recibe_leads;
  return !!Number(u.recibe_leads ?? 0);
}

export function nombreRol(u?: ConRol | null): string {
  if (!u) return '';
  return rolPorId(u.role_id)?.nombre || u.rol?.nombre || u.rol_nombre || 'Sin rol';
}
export function colorRol(u?: ConRol | null): string {
  return rolPorId(u?.role_id)?.color || u?.rol?.color || u?.rol_color || '#64748B';
}

/** Roles de los que depende `rolId`, de abajo hacia arriba (sin él). */
export function ancestrosRol(rolId?: number | null): number[] {
  const out: number[] = [];
  const vistos = new Set<number>();
  let r = rolPorId(rolId);
  while (r && r.depende_de != null && !vistos.has(r.depende_de)) {
    vistos.add(r.depende_de);
    r = rolPorId(r.depende_de);
    if (r) out.push(r.id);
  }
  return out;
}

/** Profundidad del rol en la jerarquía (dueño = 0). Para ordenar de arriba hacia abajo. */
export function nivelRol(rolId?: number | null): number {
  if (Number(rolId) === OWNER_ID) return 0;
  const r = rolPorId(rolId);
  if (!r) return 99;
  return ancestrosRol(rolId).length + (r.depende_de == null ? 1 : 0);
}

/** Roles que un usuario con permisos `actor` puede dar (no más permisos ni alcance que los suyos). */
export function rolesQuePuedeDar(actor: ConRol | null | undefined): RolInfo[] {
  if (!actor) return [];
  const rango = { propios: 0, equipo: 1, todos: 2 } as const;
  const mio = alcanceDe(actor);
  return rolesActivos().filter((r) => {
    if (esOwner(actor)) return true;
    if (r.id === OWNER_ID) return false;
    if (rango[r.alcance] > rango[mio]) return false;
    // Sin el detalle de permisos (no gestiona roles) se deja; el backend valida igual
    if (!r.permisos) return true;
    return Object.entries(r.permisos).every(([m, acc]) => acc.every((a) => puede(actor, m, a)));
  });
}
