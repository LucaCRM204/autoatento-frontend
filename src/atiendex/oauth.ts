/**
 * Vuelta de Mercado Pago / Google Calendar (OAuth): el backend redirige a la raíz de la cuenta con
 * ?agenda=mp_ok|mp_error|mp_cancelado|google_ok|google_error|google_cancelado. La usan la app de
 * Atiendex y la sección "Turnos (Atiendex)" del CRM.
 */
import { avisar } from '../ui/avisos';

const RESULTADO_OAUTH: Record<string, [string, 'ok' | 'error']> = {
  mp_ok: ['Mercado Pago conectado: las señas van a tu cuenta', 'ok'],
  mp_error: ['No se pudo conectar Mercado Pago. Probá de nuevo.', 'error'],
  mp_cancelado: ['Cancelaste la conexión con Mercado Pago', 'error'],
  google_ok: ['Google Calendar conectado', 'ok'],
  google_error: ['No se pudo conectar Google Calendar. Probá de nuevo.', 'error'],
  google_cancelado: ['Cancelaste la conexión con Google Calendar', 'error'],
};

/** ¿La URL trae la vuelta de una conexión? (sin tocarla) */
export const hayVueltaOAuth = () => new URL(window.location.href).searchParams.has('agenda');

/**
 * Si la URL trae la vuelta: muestra el aviso, saca el parámetro y devuelve la pestaña de
 * Configuración donde quedó la conexión ('cobros' o 'equipo'). Si no, null.
 */
export function leerVueltaOAuth(): 'cobros' | 'equipo' | null {
  const u = new URL(window.location.href);
  const r = u.searchParams.get('agenda');
  if (!r) return null;
  const [msg, tipo] = RESULTADO_OAUTH[r] || ['Listo', 'ok'];
  avisar(msg, tipo);
  u.searchParams.delete('agenda');
  history.replaceState(null, '', u.pathname + u.search + u.hash);
  return r.startsWith('mp') ? 'cobros' : 'equipo';
}
