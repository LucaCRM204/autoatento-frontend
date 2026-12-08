/**
 * Canal de marketing del lead (leads.canal_ref): lo manda la página (formulario o
 * "(ref: canal)" en el WhatsApp) o el CRM lo deduce de UTM / gclid / fbclid / anuncio.
 * Mismas etiquetas que el backend (services/origen.js → CANALES_REF).
 */
export const CANALES_REF: Record<string, string> = {
  'google-ads': 'Google Ads',
  'meta-ads': 'Meta Ads',
  meta: 'Meta (orgánico)',
  'google-organico': 'Google (orgánico)',
  referido: 'Referido (otra web)',
  directo: 'Directo (entró a la página)',
  'whatsapp-directo': 'WhatsApp directo',
};

/** Valor del filtro para los leads sin canal. */
export const SIN_CANAL = 'sin';

export function etiquetaCanal(c?: string | null): string {
  if (!c) return 'Sin dato';
  return CANALES_REF[c] || c.charAt(0).toUpperCase() + c.slice(1);
}

/** Canales para un filtro: los conocidos primero y después los que aparecen en los leads. */
export function opcionesCanal(presentes: Array<string | null | undefined>): Array<[string, string]> {
  const vistos = new Set(presentes.filter((c): c is string => !!c));
  const conocidos = Object.keys(CANALES_REF).filter((c) => vistos.has(c));
  const otros = [...vistos].filter((c) => !CANALES_REF[c]).sort();
  return [...conocidos, ...otros].map((c) => [c, etiquetaCanal(c)]);
}
