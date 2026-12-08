import { useEffect } from 'react';
import type { Resumen } from './api';
import { ahoraEn } from './formato';

/**
 * Si la app queda abierta y cambia el día (medianoche del negocio), recarga el resumen para que
 * "Hoy", las métricas y los valores por defecto no queden en el día anterior. Revisa cada 5 minutos
 * y cuando la ventana vuelve a tener foco.
 */
export function useDiaAlDia(res: Resumen | null, recargar: () => void) {
  useEffect(() => {
    if (!res) return;
    const revisar = () => { if (ahoraEn(res.zona).slice(0, 10) !== res.hoy) recargar(); };
    const t = window.setInterval(revisar, 5 * 60 * 1000);
    window.addEventListener('focus', revisar);
    return () => { window.clearInterval(t); window.removeEventListener('focus', revisar); };
  }, [res, recargar]);
}
