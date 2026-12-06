import { camposExtra } from '../tenant/crm';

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
