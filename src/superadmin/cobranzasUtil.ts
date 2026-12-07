/** Helpers de Panel → Cobranzas y de la pestaña Facturación del tenant. */
import { sa } from './api';

export const pesos = (n: number | null | undefined) => (n === null || n === undefined ? '—' : Number(n).toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }));
export const dmy = (f?: string | null) => (f ? f.slice(0, 10).split('-').reverse().join('/') : '—');
export const ESTADO_COBRANZA: Record<string, string> = { al_dia: 'Al día', vencido: 'Vencido', sin_ia: 'Sin IA (+10)', solo_lectura: 'Solo lectura (+20)', baja: 'Baja (+45)' };

/** Descarga un archivo del panel (Excel, comprobante, factura). */
export async function descargar(ruta: string, nombre: string) {
  const r = await sa.get(ruta, { responseType: 'blob' });
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
