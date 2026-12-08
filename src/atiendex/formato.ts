/** Atiendex: fechas y textos (sin componentes, para que React Refresh no se queje). */
import type { EstadoTurno } from './api';

export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Las fechas de la agenda son texto local 'YYYY-MM-DD HH:MM:SS' (hora del negocio). */
export const fechaDe = (dt: string) => dt.slice(0, 10);
export const horaDe = (dt: string) => dt.slice(11, 16);
export const minutos = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const diaSemana = (fecha: string) => new Date(`${fecha}T00:00:00Z`).getUTCDay();
export const sumarDias = (fecha: string, n: number) => new Date(Date.parse(`${fecha}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
/** Lunes de la semana de esa fecha. */
export const lunesDe = (fecha: string) => sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));
export const fechaLarga = (fecha: string) => { const [, m, d] = fecha.split('-'); return `${DIAS[diaSemana(fecha)]} ${Number(d)} de ${MESES[Number(m) - 1]}`; };
export const fechaCorta = (fecha: string) => { const [, m, d] = fecha.split('-'); return `${DIAS_CORTOS[diaSemana(fecha)]} ${Number(d)}/${Number(m)}`; };
export const cuando = (dt: string) => `${fechaCorta(fechaDe(dt))} ${horaDe(dt)}`;

export const plata = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `$${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 0 })}`);

export const ESTADOS: Record<EstadoTurno, { texto: string; clase: string }> = {
  pendiente_sena: { texto: 'Pendiente de seña', clase: 'bg-amber-500/15 text-atx-aviso border-amber-500/40' },
  confirmado: { texto: 'Confirmado', clase: 'bg-sky-500/15 text-sky-500 border-sky-500/40' },
  asistio: { texto: 'Asistió', clase: 'bg-emerald-500/15 text-atx-ok border-emerald-500/40' },
  no_vino: { texto: 'No vino', clase: 'bg-red-500/15 text-atx-rojo-claro border-red-500/40' },
  cancelado: { texto: 'Cancelado', clase: 'bg-zinc-500/15 text-atx-suave border-zinc-500/40 line-through' },
};

export const ORIGEN: Record<string, string> = { bot: 'Lo dio el bot', manual: 'Cargado a mano', espera: 'Desde la lista de espera' };

/** Teléfono lindo: 5491155552001 -> +54 9 11 5555-2001 */
export function telLindo(t: string | null | undefined) {
  const s = String(t || '').replace(/\D/g, '');
  const m = /^549(\d{2,4})(\d{3,4})(\d{4})$/.exec(s);
  if (s.startsWith('549110000')) return 'Prueba';
  return m ? `+54 9 ${m[1]} ${m[2]}-${m[3]}` : s ? `+${s}` : '—';
}

/** Hoy en la hora del navegador (la agenda trae su "hoy" del servidor; esto es de respaldo). */

/** Fecha y hora del negocio ('YYYY-MM-DD HH:MM:SS') en su zona, sin depender del reloj/zona de la computadora. */
export function ahoraEn(zona = 'America/Argentina/Buenos_Aires', d = new Date()): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}
/** Suma minutos a un 'YYYY-MM-DD HH:MM[:SS]' local (aritmética sin zona). */
export function masMinutos(fh: string, min: number): string {
  return new Date(new Date(`${fh.slice(0, 16).replace(' ', 'T')}:00Z`).getTime() + min * 60000).toISOString().slice(0, 19).replace('T', ' ');
}

export const COLOR_DEFECTO = '#E63946';
