/** Formatos de la pantalla de accesos (último ingreso, teléfono). */
export const fechaHora = (s?: string | null) => (s ? new Date(s).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca');
export const telefonoLindo = (t?: string | null) => (t ? `+${t}` : '');
