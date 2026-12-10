/**
 * Sando Call · Llamadas con IA: llamadas a /api/llamador y tipos.
 */
import { api } from '../api';

export type Horario = { semana: { desde: string; hasta: string }; sabado: { desde: string; hasta: string } | null };
export type Metricas = {
  contactos: number; pendientes: number; llamando: number; terminados: number; excluidos: number; llamadas: number; atendidas: number;
  interesados: number; agendados: number; volver_a_llamar: number; no_interesados: number; no_llamar: number; numero_equivocado: number;
  no_atendio: number; contestador: number; errores: number; en_curso: number; minutos: number; costo_usd: number; recuperados: number; costo_por_recuperado_usd: number | null;
};
export type Campania = {
  id: number; nombre: string; objetivo: string; estado: 'borrador' | 'activa' | 'pausada' | 'terminada'; pausa_motivo: string | null; guion: string; guion_auto: boolean;
  detalle_objetivo: string | null; voz: string | null; numero_saliente: string | null; numero_saliente_formato: string | null; simultaneas: number; max_intentos: number;
  max_duracion_seg: number; contestador: 'cortar' | 'mensaje'; mensaje_contestador: string | null; transferir_a: string | null; transferir_a_formato: string | null;
  vendedor_id: number | null; horario: Horario; propios_confirmado_at: string | null; agente_listo: boolean; created_at: string; metricas?: Metricas;
};
export type Registro = { cargado: boolean; vigente: boolean; estado: string; motivo: string | null; fecha_descarga?: string; numeros?: number; dias?: number; vence_en?: number; archivo?: string | null };
export type Resumen = {
  cuenta: { proveedor: string; numeros_salientes: Array<{ numero: string; formato: string }>; voces: Array<{ id: string; nombre: string }>; modo_prueba: boolean; numeros_prueba: Array<{ numero: string; formato: string }>; max_simultaneas: number; tiene_tope: boolean };
  proveedor: { nombre: string; titulo: string; configurado: boolean };
  cumplimiento: { registro: Registro; no_llamar: number; horario_legal: string; vigencia_dias: number };
  ajustes: { horario: Horario; retencion_dias: number };
  gasto_mes: { minutos: number; llamadas: number; costo_usd: number; tope_alcanzado: boolean };
  objetivos: Array<{ key: string; nombre: string }>;
  resultados: Record<string, string>;
  metricas: Metricas;
  campanias: Campania[];
  usuarios: Array<{ id: number; name: string; role: string }>;
  apertura: string;
  reglas: string;
};
export type Llamada = {
  id: number; campania_id: number | null; telefono: string; telefono_formato: string; nombre: string | null; estado: string; inicio: string | null; duracion_seg: number | null;
  resultado: string | null; resultado_texto: string | null; motivo_corte: string | null; resumen: string | null; puntaje: number | null; volver_at: string | null;
  acepta_whatsapp: boolean; transferida: boolean; alertas: string[]; tiene_grabacion: boolean; grabacion_borrada_at: string | null; costo_usd: number | null;
  es_prueba: boolean; lead_id: number | null; created_at: string; transcripcion?: string | null; intento: number;
};
export type Contacto = { id: number; nombre: string | null; telefono: string; telefono_formato: string; estado: string; intentos: number; resultado: string | null; resultado_texto: string | null; proximo_at: string | null; excluido_motivo: string | null; contexto: Record<string, unknown> };
export type ResumenImport = { filas: number; validos: number; invalidos: number; duplicados: number; en_registro_no_llame: number; en_no_llamar: number; ya_en_campania: number; a_cargar: number };
export type Mapeo = Record<string, number | number[] | undefined> & { extra?: number[] };
export type Turno = { rol: 'agente' | 'persona'; texto: string };
export type Analisis = { resultado: string; resultado_texto: string; puntaje: number | null; resumen: string | null; volver_fecha: string | null; acepta_whatsapp: boolean; tarea_para_vendedor: boolean };

const d = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);
const LARGO = { timeout: 120000 };

export const llamador = {
  resumen: () => d<Resumen & { ok: true }>(api.get('/llamador/resumen')),
  crear: (b: Partial<Campania>) => d<{ campania: Campania }>(api.post('/llamador/campanias', b)).then((r) => r.campania),
  campania: (id: number) => d<{ campania: Campania; metricas: Metricas; faltan: string[]; modo_prueba: boolean; prompt: string }>(api.get(`/llamador/campanias/${id}`)),
  guardar: (id: number, b: Partial<Campania>) => d<{ campania: Campania }>(api.put(`/llamador/campanias/${id}`, b)).then((r) => r.campania),
  accion: (id: number, a: 'activar' | 'pausar' | 'terminar') => d<{ campania: Campania }>(api.post(`/llamador/campanias/${id}/${a}`)).then((r) => r.campania),
  importar: (id: number, b: { nombre: string; base64: string; mapeo?: Mapeo; confirmar?: boolean; propios?: boolean }) =>
    d<{ columnas?: string[]; mapeo?: Mapeo; ejemplo?: unknown[]; filas?: number; resumen?: ResumenImport; invalidos?: Array<{ fila: number; telefono: string; motivo: string }>; cargados?: number }>(api.post(`/llamador/campanias/${id}/importar`, b, LARGO)),
  contactos: (id: number, estado = '') => d<{ contactos: Contacto[] }>(api.get(`/llamador/campanias/${id}/contactos`, { params: { estado } })).then((r) => r.contactos),
  llamadas: (id: number) => d<{ llamadas: Llamada[] }>(api.get(`/llamador/campanias/${id}/llamadas`)).then((r) => r.llamadas),
  llamada: (id: number) => d<{ llamada: Llamada }>(api.get(`/llamador/llamadas/${id}`)).then((r) => r.llamada),
  grabacion: (id: number) => api.get(`/llamador/llamadas/${id}/grabacion`, { responseType: 'blob', timeout: 60000 }).then((r) => URL.createObjectURL(r.data as Blob)),
  prueba: (id: number, numero: string) => d<{ mensaje: string }>(api.post(`/llamador/campanias/${id}/prueba`, { numero })),
  noLlamar: () => d<{ total: number; lista: Array<{ telefono: string; formato: string; origen: string; nota: string | null; created_at: string }> }>(api.get('/llamador/no-llamar')),
  agregarNoLlamar: (telefono: string, nota = '') => d(api.post('/llamador/no-llamar', { telefono, nota })),
  quitarNoLlamar: (telefono: string) => d(api.delete(`/llamador/no-llamar/${encodeURIComponent(telefono)}`)),
  registroNoLlame: (texto: string, fecha: string, archivo: string) =>
    d<{ registro: Registro }>(api.post('/llamador/registro-no-llame', texto, { params: { fecha_descarga: fecha, archivo }, headers: { 'Content-Type': 'text/plain' }, timeout: 600000, maxBodyLength: Infinity })),
  ajustes: (b: { horario?: Horario; retencion_dias?: number }) => d(api.put('/llamador/ajustes', b)),
  simular: (b: { campania_id?: number | null; objetivo?: string; historial: Turno[]; contacto?: Record<string, string> }) => d<{ texto: string; accion: string | null; alertas: string[] }>(api.post('/llamador/simulador', b, LARGO)),
  analizar: (b: { campania_id?: number | null; objetivo?: string; historial: Turno[] }) => d<{ analisis: Analisis }>(api.post('/llamador/simulador/analizar', b, LARGO)).then((r) => r.analisis),
};

/** Descarga un Excel del backend (con el token, no por link directo). */
export async function descargar(ruta: string, nombre: string, params: Record<string, string> = {}) {
  const r = await api.get(ruta, { responseType: 'blob', params, timeout: 120000 });
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const leerBase64 = (f: File) => new Promise<string>((ok, mal) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = () => mal(r.error);
  r.readAsDataURL(f);
});

export const ESTADOS: Record<Campania['estado'], { t: string; c: string }> = {
  borrador: { t: 'Borrador', c: 'bg-gray-100 text-gray-700' },
  activa: { t: 'Llamando', c: 'bg-green-100 text-green-800' },
  pausada: { t: 'Pausada', c: 'bg-amber-100 text-amber-800' },
  terminada: { t: 'Terminada', c: 'bg-slate-200 text-slate-700' },
};
export const COLOR_RESULTADO: Record<string, string> = {
  interesado: 'bg-green-100 text-green-800', agendo: 'bg-emerald-100 text-emerald-800', volver_a_llamar: 'bg-blue-100 text-blue-800',
  no_interesado: 'bg-gray-100 text-gray-700', no_llamar: 'bg-red-100 text-red-800', numero_equivocado: 'bg-orange-100 text-orange-800',
  no_atendio: 'bg-slate-100 text-slate-600', contestador: 'bg-slate-100 text-slate-600', error: 'bg-red-50 text-red-700',
};
export const usd = (n: number | null | undefined) => (n == null ? '—' : `US$ ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const fechaHora = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }) : '—');
export const hoyAR = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
