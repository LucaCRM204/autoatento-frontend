/** Editor de horarios por día (una o más franjas por día, ej. 9 a 13 y 16 a 20). */
import { Copy, Plus, X } from 'lucide-react';
import type { Horario } from './api';
import { DIAS } from './formato';

const ORDEN = [1, 2, 3, 4, 5, 6, 0]; // lunes primero

export default function Horarios({ valor, onChange, disabled = false }: { valor: Horario[]; onChange: (h: Horario[]) => void; disabled?: boolean }) {
  const delDia = (d: number) => valor.filter((h) => h.dia === d);
  const setDia = (d: number, franjas: Horario[]) => onChange([...valor.filter((h) => h.dia !== d), ...franjas].sort((a, b) => a.dia - b.dia || a.desde.localeCompare(b.desde)));
  /** Lunes -> martes a viernes (sábado y domingo quedan como estaban). */
  const copiarALaSemana = () => {
    const base = delDia(1);
    const finde = valor.filter((h) => h.dia === 0 || h.dia === 6);
    onChange([...base, ...[2, 3, 4, 5].flatMap((x) => base.map((h) => ({ ...h, dia: x }))), ...finde].sort((a, b) => a.dia - b.dia || a.desde.localeCompare(b.desde)));
  };
  return (
    <div className="space-y-1.5">
      {ORDEN.map((d) => {
        const franjas = delDia(d);
        const abierto = franjas.length > 0;
        return (
          <div key={d} className="flex flex-wrap items-center gap-2 rounded-xl border border-atx-borde px-2 py-1.5">
            <label className="flex w-28 shrink-0 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={abierto} disabled={disabled} onChange={(e) => setDia(d, e.target.checked ? [{ dia: d, desde: '09:00', hasta: '18:00' }] : [])} />
              {DIAS[d]}
            </label>
            {!abierto ? <span className="text-sm text-atx-suave">No atiende</span> : (
              <div className="flex flex-1 flex-wrap items-center gap-2">
                {franjas.map((f, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    <input type="time" aria-label={`${DIAS[d]}: desde`} className="atx-campo !w-[6.5rem] !px-2 !py-1 text-sm" value={f.desde} disabled={disabled}
                      onChange={(e) => setDia(d, franjas.map((x, j) => (j === i ? { ...x, desde: e.target.value } : x)))} />
                    <span className="text-atx-suave">a</span>
                    <input type="time" aria-label={`${DIAS[d]}: hasta`} className="atx-campo !w-[6.5rem] !px-2 !py-1 text-sm" value={f.hasta} disabled={disabled}
                      onChange={(e) => setDia(d, franjas.map((x, j) => (j === i ? { ...x, hasta: e.target.value } : x)))} />
                    {franjas.length > 1 && !disabled && <button type="button" className="p-1 text-atx-suave hover:text-atx-rojo" aria-label="Quitar franja" onClick={() => setDia(d, franjas.filter((_, j) => j !== i))}><X size={14} /></button>}
                  </span>
                ))}
                {!disabled && franjas.length < 3 && (
                  <button type="button" className="inline-flex items-center gap-1 text-xs text-atx-suave hover:text-atx-texto" onClick={() => setDia(d, [...franjas, { dia: d, desde: franjas[franjas.length - 1].hasta, hasta: '20:00' }])}>
                    <Plus size={12} /> franja
                  </button>
                )}
                {!disabled && d === 1 && (
                  <button type="button" className="ml-auto inline-flex items-center gap-1 text-xs text-atx-suave hover:text-atx-texto" onClick={copiarALaSemana} title="Copia el horario del lunes a martes, miércoles, jueves y viernes">
                    <Copy size={12} /> Copiar a la semana
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
