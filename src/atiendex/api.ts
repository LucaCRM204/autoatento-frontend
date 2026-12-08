/**
 * Atiendex: llamadas a /api/agenda y tipos. La app de Atiendex (cuentas de turnos) y la sección
 * "Agenda" del CRM (cuentas que tienen las dos cosas) usan lo mismo.
 */
import { api } from '../api';
import type { TenantInfo } from '../tenant/store';

export type Horario = { dia: number; desde: string; hasta: string };
export type Profesional = { id: number; nombre: string; color: string | null; activo: boolean; orden: number; user_id: number | null; horarios: Horario[]; servicios: number[]; gcal_calendario?: string | null };
export type Servicio = {
  id: number; nombre: string; descripcion: string | null; duracion_min: number; precio: number | null; buffer_min: number; indicaciones: string | null;
  sena_monto: number | null; volver_dias: number | null; activo: boolean; orden: number; profesionales: number[];
};
export type EstadoTurno = 'pendiente_sena' | 'confirmado' | 'asistio' | 'no_vino' | 'cancelado';
export type Turno = {
  id: number; cliente_id: number; cliente: string | null; cliente_telefono: string | null; servicio_id: number; servicio: string | null; indicaciones: string | null;
  profesional_id: number; profesional: string | null; profesional_color: string | null; inicio: string; fin: string; buffer_min: number; estado: EstadoTurno;
  origen: 'bot' | 'manual' | 'espera'; sobreturno: boolean; fuera_horario: boolean; precio: number | null; sena_monto: number | null; sena_vence: string | null;
  sena_link: string | null; sena_pagada_at: string | null; recordatorio_24_at: string | null; respuesta_recordatorio: 'confirmo' | 'reprogramo' | 'cancelo' | null;
  cancelado_por: string | null; motivo_cancelacion: string | null; notas: string | null; es_prueba: boolean;
};
export type Bloqueo = { id: number; profesional_id: number | null; tipo: 'vacaciones' | 'bloqueo' | 'cierre'; desde: string; hasta: string; motivo: string | null };
export type Reglas = {
  anticipacion_min_horas: number; anticipacion_max_dias: number; sobreturnos: boolean; cancelar_hasta_horas: number; paso_min: number; sena_minutos: number;
  recordatorio_24: boolean; recordatorio_2: boolean; espera_minutos: number; reanudar_bot_horas: number;
};
export type Bot = { nombre: string; tono: 'vos' | 'usted'; activo: boolean; saludo: string };
export type Negocio = {
  rubro: string | null; es_salud: boolean; direccion: string; como_llegar: string; horario_texto: string; formas_pago: string; obras_sociales: string; telefono: string; extra: string;
};
export type AjustesFeriados = { abre_feriados: boolean; cerrados: string[]; abiertos: string[] };
export type Alta = { completa: boolean; paso: PasoAlta; rubro: string | null; servicios: number; profesionales: number };
export type PasoAlta = 'rubro' | 'servicios' | 'equipo' | 'whatsapp' | 'probar' | 'listo';
export type Rubro = { key: string; nombre: string; es_salud: boolean; bot?: string };
export type Plantilla = Rubro & { servicios: Array<Partial<Servicio> & { nombre: string; duracion_min: number }>; horario?: Horario[] };
export type Resumen = {
  ajustes: { reglas: Reglas; bot: Bot; negocio: Negocio; feriados: AjustesFeriados; alta: { completa: boolean; paso: PasoAlta } };
  profesionales: Profesional[]; servicios: Servicio[]; alta: Alta; hoy: string; zona?: string;
  integraciones: {
    mercadopago: { disponible: boolean; conectado: boolean; cuenta?: string | null; estado?: string; error?: string | null };
    google: { disponible: boolean; profesionales: Array<{ profesional_id: number; cuenta: string | null; estado: string; error: string | null }> };
  };
  max_profesionales: number | null; rubros: Rubro[]; gestor: boolean;
};
export type Cliente = { id: number; nombre: string | null; telefono: string | null; email: string | null; notas?: string | null; no_volver: boolean; es_prueba?: boolean; turnos?: number; ultimo_turno?: string | null; proximo_turno?: string | null; created_at?: string };
export type FichaCliente = Cliente & { ausencias?: number; historial: Array<Pick<Turno, 'id' | 'inicio' | 'estado' | 'origen' | 'precio' | 'servicio' | 'profesional'>> };
export type Espera = { id: number; cliente_id: number; cliente: string | null; telefono: string | null; servicio_id: number; servicio: string | null; profesional_id: number | null; profesional: string | null; desde: string | null; hasta: string | null; estado: string; oferta_inicio: string | null; oferta_vence: string | null; avisos: number };
export type Disponible = { inicio: string; profesional_id: number; profesional: string };
export type Metricas = {
  desde: string; hasta: string; turnos: number; turnos_bot: number; fuera_horario: number; cancelados: number; asistio: number; no_vino: number; tasa_ausencia: number | null;
  ausencias_evitadas: number; confirmados_por_recordatorio: number; con_recordatorio: number; ingresos_atendidos: number; ingresos_confirmados: number; ingresos_estimados: number;
  senas_cobradas: number; ocupacion: Array<{ profesional_id: number; profesional: string; color: string | null; turnos: number; minutos_ocupados: number; minutos_disponibles: number; ocupacion: number | null }>;
};
export type Charla = { telefono: string; nombre: string | null; cliente_id: number | null; ultimo: string | null; ultimo_dir: 'in' | 'out'; ultimo_at: string; bot_activo: boolean; pausa_motivo: string | null; baja: boolean; prueba: boolean };
export type Mensaje = { id: number; direccion: 'in' | 'out'; enviado_por: string | null; texto: string | null; media: { tipo: string; url: string } | null; at: string };
export type Conversacion = { telefono: string; nombre: string | null; cliente_id: number | null; bot_activo: boolean; pausa_motivo: string | null; baja: boolean; proximos: Turno[]; mensajes: Mensaje[] };

/** ¿La cuenta es solo Atiendex (sin el embudo de ventas del CRM)? */
export const soloAtiendex = (t: TenantInfo) => !!t.modulos?.agenda && t.modulos?.crm_ventas === false;

const g = async <T>(url: string, params?: Record<string, unknown>) => (await api.get(`/agenda${url}`, { params })).data as T;
const p = async <T>(url: string, body?: unknown, timeout?: number) => (await api.post(`/agenda${url}`, body ?? {}, timeout ? { timeout } : undefined)).data as T;
const u = async <T>(url: string, body?: unknown) => (await api.put(`/agenda${url}`, body ?? {})).data as T;
const pa = async <T>(url: string, body?: unknown) => (await api.patch(`/agenda${url}`, body ?? {})).data as T;
const d = async <T>(url: string) => (await api.delete(`/agenda${url}`)).data as T;

export const agenda = {
  resumen: () => g<Resumen & { ok: true }>('/resumen'),
  turnos: (desde: string, hasta: string, profesionalId?: number | null) =>
    g<{ turnos: Turno[]; bloqueos: Bloqueo[]; feriados: Array<{ fecha: string; feriado: string }> }>('/turnos', { desde, hasta, profesional_id: profesionalId || undefined }),
  crearTurno: (b: Record<string, unknown>) => p<{ turno: Turno }>('/turnos', b),
  moverTurno: (id: number, b: { inicio?: string; profesional_id?: number; sobreturno?: boolean }) => pa<{ turno: Turno }>(`/turnos/${id}`, b),
  estado: (id: number, estado: 'confirmado' | 'asistio' | 'no_vino') => p<{ turno: Turno }>(`/turnos/${id}/estado`, { estado }),
  cancelar: (id: number, b: { motivo?: string; avisar_cliente?: boolean }) => p<{ turno: Turno }>(`/turnos/${id}/cancelar`, b),
  disponibles: (q: { servicio_id: number; profesional_id?: number | null; desde?: string; dias?: number; excluir_turno_id?: number }) =>
    g<{ disponibles: Disponible[]; sugeridos: Disponible[] }>('/disponibles', { ...q, profesional_id: q.profesional_id || undefined }),
  clientes: (q = '', offset = 0) => g<{ clientes: Cliente[]; total: number }>('/clientes', { q, offset, limite: 50 }),
  cliente: (id: number) => g<{ cliente: FichaCliente }>(`/clientes/${id}`),
  crearCliente: (b: { nombre: string; telefono: string; email?: string }) => p<{ cliente: FichaCliente }>('/clientes', b),
  guardarCliente: (id: number, b: Partial<Cliente>) => u<{ cliente: FichaCliente }>(`/clientes/${id}`, b),
  borrarCliente: (id: number) => d<{ ok: true }>(`/clientes/${id}`),
  espera: (todas = false) => g<{ espera: Espera[] }>('/espera', { todas: todas ? 1 : undefined }),
  anotarEspera: (b: Record<string, unknown>) => p<{ id: number }>('/espera', b),
  quitarEspera: (id: number) => d<{ ok: true }>(`/espera/${id}`),
  guardarProfesional: (b: Partial<Profesional>, id?: number) => (id ? u<{ profesional: Profesional }>(`/profesionales/${id}`, b) : p<{ profesional: Profesional }>('/profesionales', b)),
  guardarServicio: (b: Partial<Servicio>, id?: number) => (id ? u<{ servicio: Servicio }>(`/servicios/${id}`, b) : p<{ servicio: Servicio }>('/servicios', b)),
  bloqueos: () => g<{ bloqueos: Bloqueo[] }>('/bloqueos'),
  crearBloqueo: (b: Partial<Bloqueo>) => p<{ bloqueo: Bloqueo }>('/bloqueos', b),
  borrarBloqueo: (id: number) => d<{ ok: true }>(`/bloqueos/${id}`),
  feriados: (anio: number) => g<{ feriados: Array<{ fecha: string; nombre: string }>; ajustes: AjustesFeriados }>('/feriados', { anio }),
  ajustes: <K extends 'reglas' | 'bot' | 'negocio' | 'feriados'>(clave: K, b: Record<string, unknown>) => u<Record<K, unknown>>(`/ajustes/${clave}`, b),
  metricas: (desde: string, hasta: string) => g<{ metricas: Metricas }>('/metricas', { desde, hasta }),
  charlas: (q = '') => g<{ charlas: Charla[] }>('/mensajes', { q: q || undefined }),
  charla: (tel: string) => g<Conversacion>(`/mensajes/${tel}`),
  enviar: (tel: string, texto: string) => p<{ ok: true }>(`/mensajes/${tel}/enviar`, { texto }, 35000),
  botEnCharla: (tel: string, activo: boolean) => p<{ bot_activo: boolean }>(`/mensajes/${tel}/bot`, { activo }),
  conectarMP: () => p<{ url: string }>('/integraciones/mp'),
  desconectarMP: () => d<{ ok: true }>('/integraciones/mp'),
  conectarGoogle: (profId: number) => p<{ url: string }>(`/integraciones/google/${profId}`),
  desconectarGoogle: (profId: number) => d<{ ok: true }>(`/integraciones/google/${profId}`),
  alta: () => g<{ alta: Alta; rubros: Rubro[]; plantilla: Plantilla | null }>('/alta'),
  elegirRubro: (rubro: string) => p<{ plantilla: Plantilla }>('/alta/rubro', { rubro }),
  altaServicios: (servicios: Array<Partial<Servicio>>) => p<{ servicios: Servicio[] }>('/alta/servicios', { servicios }),
  altaEquipo: (profesionales: Array<{ id?: number; nombre: string; horarios: Horario[] }>) => p<{ profesionales: Profesional[] }>('/alta/equipo', { profesionales }),
  altaPaso: (paso: PasoAlta) => p<{ alta: Alta }>('/alta/paso', { paso }),
  probar: (texto: string) => p<{ telefono: string; respuestas: string[] }>('/probar', { texto }, 95000),
  borrarPruebas: () => d<{ clientes: number; mensajes: number }>('/pruebas'),
};
