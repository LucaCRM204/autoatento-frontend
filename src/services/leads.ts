import { api } from "../api";

/** Lead tal como lo devuelve la API (fila de la tabla leads + agregados). */
export type Lead = {
  id: number;
  nombre?: string;
  telefono?: string;
  modelo?: string | null;
  marca?: string;
  formaPago?: string | null;
  infoUsado?: string;
  entrega?: boolean;
  fecha?: string;
  estado?: string;
  vendedor?: number | null;
  assigned_to?: number | null;
  notas?: string;
  fuente?: string;
  /** Canal de marketing (google-ads, meta-ads, instagram...); null si no se sabe. */
  canal_ref?: string | null;
  etiqueta?: string | null;
  campos?: unknown;
  atender_humano?: number | boolean;
  atender_motivo?: string | null;
  atender_desde?: string | null;
  historial?: Array<{ estado: string; timestamp: string; usuario: string }>;
  created_by?: number | null;
  created_at?: string | null;
  last_status_change?: string | null;
  notas_count?: number | string;
  /** 1 = en etapa Nuevo y sin contacto de una persona */
  sin_atender?: number;
  notas_sin_leer?: number | string;
  recordatorios?: Array<{ id: number; fecha: string; hora: string; descripcion: string; completado: boolean }>;
};

/** Lo que se puede mandar al crear o editar un lead. */
export type LeadCambios = Partial<Omit<Lead, 'id'>> & {
  /** Alta sin vendedor (solo jefes): el lead queda en "sin asignar". */
  sin_asignar?: boolean;
  /** Cargarlo aunque ya haya un lead con ese teléfono (después de avisar). */
  forzar_duplicado?: boolean;
};

export const listLeads = async (): Promise<Lead[]> => {
  // Con miles de leads la primera carga puede tardar más que el timeout general
  const response = await api.get("/leads", { timeout: 60000 });
  return response.data.leads || response.data || [];
};

export const createLead = async (p: LeadCambios): Promise<Lead> => {
  const response = await api.post("/leads", p);
  return response.data.lead || response.data;
};

export const updateLead = async (id: number, p: LeadCambios): Promise<Lead> => {
  const response = await api.put(`/leads/${id}`, p);
  return response.data.lead || response.data;
};

export const deleteLead = async (id: number) =>
  (await api.delete(`/leads/${id}`)).data;
