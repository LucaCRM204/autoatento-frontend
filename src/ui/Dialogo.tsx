import type { HTMLAttributes, ReactNode } from 'react';
import { useDialogo } from './useDialogo';

/**
 * Panel de un modal: role="dialog", aria-modal, foco atrapado adentro,
 * Esc para cerrar y el foco vuelve al botón que lo abrió (ver useDialogo).
 * Va adentro del fondo oscuro (el div "fixed inset-0").
 */
export default function Dialogo({ onClose, etiqueta, children, ...resto }: {
  onClose: () => void;
  /** Nombre del diálogo para lectores de pantalla (si no hay aria-labelledby). */
  etiqueta?: string;
  children: ReactNode;
} & HTMLAttributes<HTMLDivElement>) {
  const ref = useDialogo<HTMLDivElement>(onClose);
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={resto['aria-labelledby'] ? undefined : etiqueta} {...resto}>
      {children}
    </div>
  );
}
