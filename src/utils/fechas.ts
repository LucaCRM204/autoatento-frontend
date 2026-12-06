/**
 * Fechas en la hora del navegador. `toISOString()` da la fecha en UTC: en Argentina,
 * de 21 a 24 h ya es "mañana" (y el último día del mes, "el mes que viene").
 */
const dos = (n: number) => String(n).padStart(2, '0');

/** YYYY-MM-DD en hora local. */
export const diaLocal = (d: Date = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

/** YYYY-MM en hora local. */
export const mesLocal = (d: Date = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;
