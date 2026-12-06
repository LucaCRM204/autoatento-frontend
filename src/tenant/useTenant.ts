import { createContext, useContext } from 'react';
import type { Modulo, TenantInfo } from './store';

export interface TenantContextValue {
  tenant: TenantInfo;
  /** ¿Está prendido el módulo? */
  modulo: (m: Modulo) => boolean;
  /** Nombre visible (branding), con fallback a PymeAtenta. */
  nombreMarca: string;
  /** Vuelve a leer el tenant del servidor (nombre, logo, color, módulos). */
  recargar: () => void;
}

export const Ctx = createContext<TenantContextValue | null>(null);

export function useTenant(): TenantContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTenant fuera de TenantProvider');
  return v;
}
