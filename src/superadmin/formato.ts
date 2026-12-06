/** Formatos y utilidades del panel superadmin (fuera de ui.tsx, que solo exporta componentes). */
export const usd = (n: number | null | undefined, dec = 2) => (n === null || n === undefined ? '—' : `US$ ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`);
export const plata = (n: number | null | undefined, moneda = 'ARS') => (n === null || n === undefined ? '—' : `${moneda === 'ARS' ? '$' : `${moneda} `}${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`);

export const EVENTO_TOAST = 'pymeatenta:toast';

/** Toast simple: toast('Guardado') desde cualquier lado. */
export function toast(mensaje: string, tipo: 'ok' | 'error' = 'ok') {
  window.dispatchEvent(new CustomEvent(EVENTO_TOAST, { detail: { mensaje, tipo } }));
}

export const fecha = (s?: string | null) => (s ? new Date(s).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** "a, b\nc" -> ['a','b','c'] */
export const lista = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
