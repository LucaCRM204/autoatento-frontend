/** Contador de avisos sin resolver del panel superadmin. */
import { useEffect, useState } from 'react';
import { sa } from './api';

export const EVENTO_AVISOS = 'pa:avisos';

/** Cantidad de avisos nuevos, refrescada cada minuto y cuando se resuelve uno. */
export function useAvisosNuevos() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let vivo = true;
    const cargar = () => sa.get('/avisos/contador').then((r) => { if (vivo) setN(r.data.nuevos); }).catch(() => {});
    cargar();
    const t = window.setInterval(cargar, 60_000);
    const on = (e: Event) => setN((e as CustomEvent<number>).detail);
    window.addEventListener(EVENTO_AVISOS, on);
    return () => { vivo = false; window.clearInterval(t); window.removeEventListener(EVENTO_AVISOS, on); };
  }, []);
  return n;
}
