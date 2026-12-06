/**
 * Campos personalizados y etiqueta (caliente / tibio / frío) de un lead,
 * según la config del rubro del tenant (src/tenant/crm.ts).
 *
 *   <CamposNuevoLead />      inputs del alta (ids new-campo-<key> y new-etiqueta,
 *                            se leen con leerCamposNuevoLead() como el resto del form)
 *   <EtiquetaChip />         chip de color para listas y tarjetas
 *   <EtiquetaSelector />     cambiar la etiqueta desde la ficha
 *   <CamposFicha />          ver y editar los campos en la ficha del lead
 */
import { useState } from 'react';
import { camposExtra, colorSuave, etiqueta as buscarEtiqueta, etiquetas, valorCampo, type Campo } from '../tenant/crm';

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500';

function tipoInput(c: Campo): string {
  switch (c.tipo) {
    case 'numero': case 'moneda': return 'number';
    case 'fecha': return 'date';
    case 'telefono': return 'tel';
    case 'email': return 'email';
    default: return 'text';
  }
}

function InputCampo({ c, id, valor, onChange }: { c: Campo; id?: string; valor?: unknown; onChange?: (v: unknown) => void }) {
  const val = valor === undefined || valor === null ? '' : valor;
  if (c.tipo === 'select') {
    return (
      <select id={id} className={inputCls} defaultValue={onChange ? undefined : String(val)} value={onChange ? String(val) : undefined}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}>
        <option value="">—</option>
        {(c.opciones || []).map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  if (c.tipo === 'si_no') {
    const checked = val === true || val === 1 || val === '1' || val === 'true';
    return (
      <input type="checkbox" id={id} className="rounded border-gray-300 text-blue-600 h-5 w-5"
        defaultChecked={onChange ? undefined : checked} checked={onChange ? checked : undefined}
        onChange={onChange ? (e) => onChange(e.target.checked) : undefined} />
    );
  }
  if (c.tipo === 'texto_largo') {
    return (
      <textarea id={id} rows={2} className={inputCls} placeholder={c.placeholder}
        defaultValue={onChange ? undefined : String(val)} value={onChange ? String(val) : undefined}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined} />
    );
  }
  return (
    <input type={tipoInput(c)} id={id} className={inputCls} placeholder={c.placeholder}
      defaultValue={onChange ? undefined : String(val)} value={onChange ? String(val) : undefined}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined} />
  );
}

/** Inputs extra del modal "Nuevo lead". */
export function CamposNuevoLead() {
  const campos = camposExtra();
  const tags = etiquetas();
  return (
    <>
      {campos.map((c) => (
        <div key={c.key} className={c.tipo === 'texto_largo' ? 'col-span-2' : ''}>
          <label className="block text-sm font-medium text-gray-700 mb-1">{c.label}{c.requerido ? ' *' : ''}</label>
          <InputCampo c={c} id={`new-campo-${c.key}`} />
        </div>
      ))}
      {tags.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Temperatura</label>
          <select id="new-etiqueta" className={inputCls} defaultValue="">
            <option value="">Sin etiqueta</option>
            {tags.map((t) => <option key={t.key} value={t.key}>{t.icono ? `${t.icono} ` : ''}{t.label}</option>)}
          </select>
        </div>
      )}
    </>
  );
}

/** Lee los inputs de CamposNuevoLead. Devuelve { campos, etiqueta, faltan }. */
export function leerCamposNuevoLead(): { campos: Record<string, unknown> | null; etiqueta: string | null; faltan: string[] } {
  const campos: Record<string, unknown> = {};
  const faltan: string[] = [];
  for (const c of camposExtra()) {
    const el = document.getElementById(`new-campo-${c.key}`) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
    if (!el) continue;
    const v = c.tipo === 'si_no' ? (el as HTMLInputElement).checked : el.value.trim();
    if (v !== '' && v !== false) campos[c.key] = v;
    else if (c.requerido) faltan.push(c.label);
  }
  const et = (document.getElementById('new-etiqueta') as HTMLSelectElement | null)?.value || null;
  return { campos: Object.keys(campos).length ? campos : null, etiqueta: et, faltan };
}

export function limpiarCamposNuevoLead() {
  for (const c of camposExtra()) {
    const el = document.getElementById(`new-campo-${c.key}`) as HTMLInputElement | null;
    if (!el) continue;
    if (c.tipo === 'si_no') el.checked = false;
    else el.value = '';
  }
  const et = document.getElementById('new-etiqueta') as HTMLSelectElement | null;
  if (et) et.value = '';
}

export function EtiquetaChip({ etiqueta, className = '' }: { etiqueta?: string | null; className?: string }) {
  const t = buscarEtiqueta(etiqueta);
  if (!t) return null;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${colorSuave(t.color)} ${className}`}>
      {t.icono && <span>{t.icono}</span>}{t.label}
    </span>
  );
}

export function EtiquetaSelector({ etiqueta, onChange, disabled }: {
  etiqueta?: string | null; onChange: (v: string | null) => void; disabled?: boolean;
}) {
  const tags = etiquetas();
  if (!tags.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.map((t) => {
        const activa = etiqueta === t.key;
        return (
          <button key={t.key} type="button" disabled={disabled}
            onClick={() => onChange(activa ? null : t.key)}
            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-sm transition ${activa ? `${colorSuave(t.color)} ring-2 ring-offset-1 ring-gray-300 font-semibold` : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'} disabled:opacity-50`}>
            {t.icono && <span>{t.icono}</span>}{t.label}
          </button>
        );
      })}
    </div>
  );
}

/** Ficha: muestra los campos del rubro y permite editarlos. */
export function CamposFicha({ campos, onGuardar, puedeEditar = true }: {
  campos?: Record<string, unknown> | null;
  onGuardar: (campos: Record<string, unknown>) => Promise<void> | void;
  puedeEditar?: boolean;
}) {
  const defs = camposExtra();
  const [editando, setEditando] = useState(false);
  const [borrador, setBorrador] = useState<Record<string, unknown>>({});
  const [guardando, setGuardando] = useState(false);
  if (!defs.length) return null;

  const empezar = () => { setBorrador({ ...(campos || {}) }); setEditando(true); };
  const guardar = async () => {
    setGuardando(true);
    try {
      // Los vacíos se mandan como '' para que el backend los borre
      const out: Record<string, unknown> = {};
      for (const c of defs) out[c.key] = borrador[c.key] ?? '';
      await onGuardar(out);
      setEditando(false);
    } catch (e: any) {
      alert(e?.response?.data?.error || e?.message || 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-medium text-gray-800">Datos adicionales</h4>
        {puedeEditar && !editando && (
          <button type="button" onClick={empezar} className="text-sm text-blue-600 hover:underline">Editar</button>
        )}
      </div>
      {!editando ? (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {defs.map((c) => (
            <div key={c.key}>
              <dt className="text-gray-500">{c.label}</dt>
              <dd className="text-gray-900">{valorCampo(c, campos?.[c.key]) || <span className="text-gray-400">—</span>}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {defs.map((c) => (
              <div key={c.key} className={c.tipo === 'texto_largo' ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-gray-600 mb-1">{c.label}{c.requerido ? ' *' : ''}</label>
                <InputCampo c={c} valor={borrador[c.key]} onChange={(v) => setBorrador((b) => ({ ...b, [c.key]: v }))} />
              </div>
            ))}
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEditando(false)} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg">Cancelar</button>
            <button type="button" onClick={guardar} disabled={guardando} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Resumen corto para listas: etiqueta + campos del rubro marcados "en_lista" (o los 2 primeros). */
export function ResumenLead({ lead }: { lead: { etiqueta?: string | null; campos?: Record<string, unknown> | null } }) {
  const defs = camposExtra();
  const visibles = (defs.some((c) => c.en_lista) ? defs.filter((c) => c.en_lista) : defs.slice(0, 2))
    .map((c) => [c, valorCampo(c, lead.campos?.[c.key])] as const)
    .filter(([, v]) => v);
  if (!lead.etiqueta && !visibles.length) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <EtiquetaChip etiqueta={lead.etiqueta} />
      {visibles.map(([c, v]) => (
        <span key={c.key} className="text-xs text-gray-600" title={c.label}>
          <span className="text-gray-400">{c.label}:</span> {v}
        </span>
      ))}
    </div>
  );
}
