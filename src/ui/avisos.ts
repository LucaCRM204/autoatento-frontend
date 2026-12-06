/**
 * Avisos y confirmaciones del CRM, sin alert()/confirm() del navegador.
 *   avisar('Lead guardado')                 → toast verde
 *   avisar('No se pudo guardar', 'error')   → toast rojo
 *   if (await confirmar({ titulo: '¿Eliminar el lead?', peligro: true })) ...
 *   const nombre = await pedirTexto({ titulo: 'Nombre de la etapa' });  // null si cancela
 * Los dibuja <CapaAvisos /> (src/ui/CapaAvisos.tsx), montado una vez en main.tsx.
 */
export type TipoAviso = 'ok' | 'error' | 'info';

export const EVENTO_AVISO = 'pymeatenta:aviso';
export const EVENTO_CONFIRMAR = 'pymeatenta:confirmar';

export interface PedidoConfirmacion {
  titulo: string;
  texto?: string;
  confirmarTexto?: string;
  cancelarTexto?: string;
  peligro?: boolean;
  /** Si viene, el modal muestra un campo de texto (ver pedirTexto). */
  campo?: { placeholder?: string; valorInicial?: string; opcional?: boolean };
}

/** Muestra un aviso. Si no se indica el tipo, se deduce del texto (❌/Error → error). */
export function avisar(mensaje: string, tipo?: TipoAviso) {
  const t: TipoAviso = tipo || (/^\s*(❌|⚠️)|\berror\b|no se pudo/i.test(mensaje) ? 'error' : 'ok');
  window.dispatchEvent(new CustomEvent(EVENTO_AVISO, { detail: { mensaje: mensaje.replace(/^\s*(✅|❌|⚠️)\s*/, ''), tipo: t } }));
}

/** Pide confirmación en un modal. Resuelve true si confirma. */
export function confirmar(p: PedidoConfirmacion | string): Promise<boolean> {
  const pedido = typeof p === 'string' ? { titulo: p } : p;
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent(EVENTO_CONFIRMAR, { detail: { ...pedido, resolve } }));
  });
}

/** Pide un texto en un modal (reemplaza a prompt()). Resuelve null si cancela. */
export function pedirTexto(p: PedidoConfirmacion & { campo?: PedidoConfirmacion['campo'] }): Promise<string | null> {
  return new Promise((resolve) => {
    const pedido = { confirmarTexto: 'Aceptar', ...p, campo: p.campo || {} };
    window.dispatchEvent(new CustomEvent(EVENTO_CONFIRMAR, {
      detail: { ...pedido, resolve: (ok: boolean, valor?: string) => resolve(ok ? (valor ?? '').trim() : null) },
    }));
  });
}

/** Mensaje claro a partir de un error de axios / fetch. */
export function mensajeDeError(e: unknown, porDefecto = 'No se pudo completar la acción. Probá de nuevo.'): string {
  const err = e as { response?: { data?: { error?: string; message?: string; mensaje?: string } }; code?: string; message?: string };
  const d = err?.response?.data;
  if (d?.error || d?.mensaje || d?.message) return String(d.error || d.mensaje || d.message);
  if (err?.code === 'ECONNABORTED') return 'El servidor tardó demasiado en responder. Probá de nuevo.';
  if (err?.message === 'Network Error') return 'Sin conexión con el servidor. Revisá tu internet y probá de nuevo.';
  return porDefecto;
}

/** Código HTTP de un error de axios (undefined si no hubo respuesta: sin conexión). */
export function estadoHttp(e: unknown): number | undefined {
  return (e as { response?: { status?: number } })?.response?.status;
}
