import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * Devuelve una función estable que siempre llama a la última versión de `fn`.
 * Sirve para usarla dentro de un efecto sin que el efecto se vuelva a correr cada vez
 * que cambia algo que `fn` lee (filtros, listas, etc.).
 */
export function useEvento<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args: A) => ref.current(...args), []);
}
