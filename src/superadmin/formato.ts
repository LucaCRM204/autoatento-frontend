/** Formatos de números y plata del panel superadmin. */
export const usd = (n: number | null | undefined, dec = 2) => (n === null || n === undefined ? '—' : `US$ ${Number(n).toLocaleString('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`);
export const plata = (n: number | null | undefined, moneda = 'ARS') => (n === null || n === undefined ? '—' : `${moneda === 'ARS' ? '$' : `${moneda} `}${Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`);
