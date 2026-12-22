import { api } from "../api";

export type User = {
  id: number;
  name: string;
  email: string;
  role: string; // valor viejo, solo informativo: decidir siempre con permisos.ts
  role_id?: number | null;
  rol_nombre?: string | null;
  rol_color?: string | null;
  rol_alcance?: string | null;
  recibe_leads?: number | boolean | null;
  // Solo en el usuario logueado (login / me)
  alcance?: string | null;
  permisos?: Record<string, string[]> | null;
  rol?: { id: number | null; nombre: string; color: string } | null;
  reportsTo: number | null;
  active: number | boolean;
  // Estado de acceso (solo lo reciben dueño, admin y gerentes)
  telefono?: string | null;
  bloqueado?: boolean;
  debe_cambiar_clave?: boolean;
  ultimo_ingreso?: string | null;
};

export const listUsers = async (): Promise<User[]> => {
  const response = await api.get("/users");
  return response.data.users || response.data || [];
};

/** Alta: si no se manda contraseña, el backend manda una invitación por email. */
export type UsuarioCreado = User & { invitacion?: { enviada: boolean; link?: string } };

export const createUser = async (p: Partial<User> & { password?: string }): Promise<UsuarioCreado> => {
  const response = await api.post("/users", p);
  return response.data.user || response.data;
};

export const deleteUser = async (id: number) =>
  (await api.delete(`/users/${id}`)).data;

export type PreviaBaja = { leads_abiertos: number; leads_cerrados: number; subordinados: number };
export type ResultadoBaja = { reasignados: number; sin_destino: number; subordinados_movidos: number; por_usuario: Record<string, number> };

/** Qué pasa si se da de baja (leads abiertos que se reparten, gente a cargo). */
export const previaBaja = async (id: number): Promise<PreviaBaja> =>
  (await api.get(`/users/${id}/baja`)).data;

/** Dar de baja: no entra más, sus leads abiertos se reparten y su equipo pasa a su jefe. */
export const darDeBaja = async (id: number): Promise<ResultadoBaja> =>
  (await api.post(`/users/${id}/baja`, {}, { timeout: 60000 })).data;

export const updateUser = async (id: number, p: Partial<User> & { password?: string }) => {
  const response = await api.put(`/users/${id}`, p);
  return response.data.user || response.data;
};
