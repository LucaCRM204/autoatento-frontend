/**
 * Configuración del CRM (dueño / admin del tenant).
 *
 * Edita lo que viene de la plantilla del rubro: marca (nombre y logo),
 * etapas del embudo, campos, etiquetas, fuentes, plantillas de WhatsApp,
 * prompts del bot y del agente IA, y textos (vocabulario y nombres de roles).
 * Cada sección se guarda por separado (PUT /api/configuracion/crm) y se puede
 * volver a la plantilla del rubro.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import { aplicarCrm, colorFuerte, colorSuave, type CrmConfig } from '../tenant/crm';
import { urlRecurso } from '../tenant/store';

type Seccion = 'marca' | 'etapas' | 'campos' | 'etiquetas' | 'fuentes' | 'plantillas' | 'prompts' | 'textos';

interface Vista {
  rubro: string;
  rubros: { key: string; nombre: string; descripcion: string }[];
  colores: string[];
  tipos_etapa: string[];
  tipos_campo: string[];
  crm: CrmConfig;
  marca: { nombre: string; logo_url: string | null };
  puede_editar: boolean;
  /** Consumo de IA del mes (solo dueño/admin). */
  ia?: { mes: string; gastado_usd: number; tope_usd: number | null; porcentaje: number | null; bloqueado: boolean; llamadas: number; tokens_entrada: number; tokens_salida: number } | null;
}

const SECCIONES: { key: Seccion; label: string }[] = [
  { key: 'marca', label: 'Marca' },
  { key: 'etapas', label: 'Etapas' },
  { key: 'campos', label: 'Campos' },
  { key: 'etiquetas', label: 'Etiquetas' },
  { key: 'fuentes', label: 'Fuentes' },
  { key: 'plantillas', label: 'Plantillas' },
  { key: 'prompts', label: 'Bot y Agente IA' },
  { key: 'textos', label: 'Textos' },
];

const TIPO_ETAPA_LABEL: Record<string, string> = {
  abierta: 'En curso', ganada: 'Ganada', perdida: 'Perdida', invalida: 'Inválida', bloqueada: 'Bloqueada',
};
const TIPO_CAMPO_LABEL: Record<string, string> = {
  texto: 'Texto', texto_largo: 'Texto largo', numero: 'Número', moneda: 'Importe', fecha: 'Fecha',
  select: 'Desplegable', si_no: 'Sí / No', telefono: 'Teléfono', email: 'Email',
};
const ETAPAS_SISTEMA: Record<string, string> = { nuevo: 'abierta', vendido: 'ganada', perdido: 'perdida' };
const VOCAB_LABEL: Record<string, string> = {
  lead: 'Lead (singular)', leads: 'Leads (plural)', item: 'Lo que consulta (ej. Modelo, Propiedad)',
  item_plural: 'Plural de lo anterior', venta: 'Venta', ventas: 'Ventas', cliente: 'Cliente',
};
const ROL_LABEL: Record<string, string> = {
  owner: 'Dueño', director: 'Admin', gerente: 'Gerente', supervisor: 'Supervisor', vendedor: 'Vendedor',
};

const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none';

/** "Visita agendada" -> "visita_agendada" */
function claveDe(label: string, usadas: string[]): string {
  const base = label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || 'item';
  let k = base;
  let i = 2;
  while (usadas.includes(k)) k = `${base}_${i++}`;
  return k;
}

function mover<T>(arr: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const out = [...arr];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export default function Configuracion({ onMarcaCambiada }: { onMarcaCambiada?: () => void }) {
  const [vista, setVista] = useState<Vista | null>(null);
  const [error, setError] = useState('');
  const [seccion, setSeccion] = useState<Seccion>('marca');

  const cargar = async () => {
    try {
      const { data } = await api.get('/configuracion');
      setVista(data);
      setError('');
    } catch (e: any) {
      setError(e?.response?.data?.error || 'No se pudo cargar la configuración');
    }
  };
  useEffect(() => { cargar(); }, []);

  if (error) return <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4">{error}</div>;
  if (!vista) return <div className="text-gray-500">Cargando configuración…</div>;

  const guardarCrm = async (cambios: Record<string, unknown>) => {
    const { data } = await api.put('/configuracion/crm', cambios);
    setVista(data);
    aplicarCrm(data.crm);
  };

  const personalizado = vista.crm.personalizado || [];
  const rubroNombre = vista.rubros.find((r) => r.key === vista.rubro)?.nombre || vista.crm.rubro_nombre;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Configuración</h2>
        <p className="text-sm text-gray-600 mt-1">
          Rubro: <strong>{rubroNombre}</strong>. Todo parte de la plantilla del rubro y lo podés adaptar a tu negocio.
          {!vista.puede_editar && ' Solo el dueño o un admin pueden hacer cambios.'}
        </p>
      </div>

      {vista.ia && <ConsumoIa ia={vista.ia} />}

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {SECCIONES.map((s) => {
          const tocada = s.key === 'prompts'
            ? personalizado.includes('prompt_bot') || personalizado.includes('prompt_agente')
            : s.key === 'textos' ? personalizado.includes('vocabulario') || personalizado.includes('roles')
            : personalizado.includes(s.key);
          return (
            <button key={s.key} onClick={() => setSeccion(s.key)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${seccion === s.key ? 'bg-blue-600 text-white' : 'text-gray-700 hover:bg-gray-100'}`}>
              {s.label}{tocada && <span title="Personalizado" className="ml-1">•</span>}
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5">
        {seccion === 'marca' && <Marca vista={vista} onGuardado={(v) => { setVista(v); onMarcaCambiada?.(); }} />}
        {seccion === 'etapas' && <Etapas vista={vista} guardar={guardarCrm} />}
        {seccion === 'campos' && <Campos vista={vista} guardar={guardarCrm} />}
        {seccion === 'etiquetas' && <Etiquetas vista={vista} guardar={guardarCrm} />}
        {seccion === 'fuentes' && <Fuentes vista={vista} guardar={guardarCrm} />}
        {seccion === 'plantillas' && <Plantillas vista={vista} guardar={guardarCrm} />}
        {seccion === 'prompts' && <Prompts vista={vista} guardar={guardarCrm} />}
        {seccion === 'textos' && <Textos vista={vista} guardar={guardarCrm} />}
      </div>
    </div>
  );
}

// ─── piezas comunes ───

type Guardar = (cambios: Record<string, unknown>) => Promise<void>;

function Pie({ vista, secciones, valor, guardar, extra }: {
  vista: Vista; secciones: string[]; valor: () => Record<string, unknown>; guardar: Guardar; extra?: ReactNode;
}) {
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!vista.puede_editar) return null;
  const correr = async (cambios: Record<string, unknown>, ok: string) => {
    setOcupado(true);
    setEstado(null);
    try {
      await guardar(cambios);
      setEstado({ tipo: 'ok', msg: ok });
    } catch (e: any) {
      setEstado({ tipo: 'error', msg: e?.response?.data?.error || 'No se pudo guardar' });
    } finally {
      setOcupado(false);
    }
  };
  const personalizada = secciones.some((s) => (vista.crm.personalizado || []).includes(s));
  return (
    <div className="flex flex-wrap items-center gap-3 pt-4 mt-4 border-t border-gray-100">
      <button disabled={ocupado} onClick={() => correr(valor(), 'Guardado. Los cambios ya se ven en el CRM.')}
        className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
        {ocupado ? 'Guardando…' : 'Guardar'}
      </button>
      {personalizada && (
        <button disabled={ocupado}
          onClick={() => {
            if (!confirm('¿Volver a la plantilla del rubro? Se pierden los cambios de esta sección.')) return;
            correr(Object.fromEntries(secciones.map((s) => [s, null])), 'Listo: volvió a la plantilla del rubro.');
          }}
          className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          Volver a la plantilla
        </button>
      )}
      {extra}
      {estado && <span className={`text-sm ${estado.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{estado.msg}</span>}
    </div>
  );
}

function SelectorColor({ colores, valor, onChange, suave, disabled }: {
  colores: string[]; valor: string; onChange: (c: string) => void; suave?: boolean; disabled?: boolean;
}) {
  return (
    <select value={valor} onChange={(e) => onChange(e.target.value)} disabled={disabled}
      className={`px-2 py-1.5 rounded-lg text-sm border ${suave ? colorSuave(valor) : `${colorFuerte(valor)} text-white border-transparent`}`}>
      {colores.map((c) => <option key={c} value={c} className="bg-white text-gray-900">{c}</option>)}
    </select>
  );
}

function BotonesFila({ i, total, onMover, onBorrar, puedeBorrar = true, disabled }: {
  i: number; total: number; onMover: (d: -1 | 1) => void; onBorrar: () => void; puedeBorrar?: boolean; disabled?: boolean;
}) {
  if (disabled) return null;
  return (
    <div className="flex items-center gap-1 shrink-0">
      <button type="button" disabled={i === 0} onClick={() => onMover(-1)} className="px-2 py-1 text-gray-500 hover:bg-gray-100 rounded disabled:opacity-30" title="Subir">↑</button>
      <button type="button" disabled={i === total - 1} onClick={() => onMover(1)} className="px-2 py-1 text-gray-500 hover:bg-gray-100 rounded disabled:opacity-30" title="Bajar">↓</button>
      <button type="button" disabled={!puedeBorrar} onClick={onBorrar} className="px-2 py-1 text-red-600 hover:bg-red-50 rounded disabled:opacity-30" title={puedeBorrar ? 'Quitar' : 'Obligatoria'}>✕</button>
    </div>
  );
}

// ─── Marca ───

function Marca({ vista, onGuardado }: { vista: Vista; onGuardado: (v: Vista) => void }) {
  const [nombre, setNombre] = useState(vista.marca.nombre || '');
  const [logo, setLogo] = useState<string | null>(vista.marca.logo_url);
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; msg: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const elegirArchivo = (f?: File) => {
    if (!f) return;
    if (!/^image\/(png|jpe?g|svg\+xml|webp|gif)$/.test(f.type)) return setEstado({ tipo: 'error', msg: 'Formato no soportado (PNG, JPG, SVG, WEBP o GIF)' });
    if (f.size > 280 * 1024) return setEstado({ tipo: 'error', msg: 'El logo tiene que pesar menos de 280 KB' });
    const r = new FileReader();
    r.onload = () => setLogo(String(r.result));
    r.readAsDataURL(f);
  };

  const guardar = async () => {
    setOcupado(true);
    setEstado(null);
    try {
      const cambios: Record<string, unknown> = { nombre };
      if (logo !== vista.marca.logo_url) cambios.logo_url = logo;
      const { data } = await api.put('/configuracion/marca', cambios);
      onGuardado(data);
      setLogo(data.marca.logo_url);
      setEstado({ tipo: 'ok', msg: 'Guardado. Tu equipo lo ve la próxima vez que abra el CRM.' });
    } catch (e: any) {
      setEstado({ tipo: 'error', msg: e?.response?.data?.error || 'No se pudo guardar' });
    } finally {
      setOcupado(false);
    }
  };

  const src = logo ? (logo.startsWith('data:') ? logo : urlRecurso(logo)) : null;
  return (
    <div className="space-y-4 max-w-xl">
      <p className="text-sm text-gray-600">El nombre y el logo que ven tus vendedores en el CRM.</p>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la empresa</label>
        <input className={input} value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} disabled={!vista.puede_editar} />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Logo</label>
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center overflow-hidden">
            {src ? <img src={src} alt="Logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-gray-400">Sin logo</span>}
          </div>
          {vista.puede_editar && (
            <div className="flex flex-col gap-2">
              <label className="px-3 py-1.5 rounded-lg border border-gray-300 text-sm cursor-pointer hover:bg-gray-50 w-fit">
                Subir imagen
                <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp,image/gif" className="hidden"
                  onChange={(e) => elegirArchivo(e.target.files?.[0])} />
              </label>
              {logo && <button type="button" onClick={() => setLogo(null)} className="text-sm text-red-600 hover:underline w-fit">Quitar logo</button>}
            </div>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">PNG, JPG, SVG o WEBP de hasta 280 KB. Mejor cuadrado y con fondo transparente.</p>
      </div>
      {vista.puede_editar && (
        <div className="flex items-center gap-3 pt-2">
          <button disabled={ocupado} onClick={guardar} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {ocupado ? 'Guardando…' : 'Guardar'}
          </button>
          {estado && <span className={`text-sm ${estado.tipo === 'ok' ? 'text-green-700' : 'text-red-600'}`}>{estado.msg}</span>}
        </div>
      )}
    </div>
  );
}

// ─── Etapas ───

function Etapas({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [etapas, setEtapas] = useState(vista.crm.etapas);
  useEffect(() => setEtapas(vista.crm.etapas), [vista.crm.etapas]);
  const ed = vista.puede_editar;
  const set = (i: number, patch: Partial<(typeof etapas)[number]>) => setEtapas((a) => a.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        Las etapas del embudo, en el orden en que aparecen. <strong>Nuevo</strong>, <strong>Vendido</strong> y <strong>Perdido</strong> son obligatorias
        (les podés cambiar el nombre: por ejemplo "Asistió" en un consultorio). El tipo define cómo se cuentan en reportes y qué hace el agente IA.
      </p>
      <div className="space-y-2">
        {etapas.map((e, i) => {
          const sistema = ETAPAS_SISTEMA[e.key];
          return (
            <div key={e.key} className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-gray-200">
              <span className={`w-3 h-3 rounded-full ${colorFuerte(e.color)}`} />
              <input className={`${input} flex-1 min-w-[160px]`} value={e.label} maxLength={40} disabled={!ed} onChange={(ev) => set(i, { label: ev.target.value })} />
              <SelectorColor colores={vista.colores} valor={e.color} onChange={(c) => set(i, { color: c })} disabled={!ed} />
              <select className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm" value={e.tipo} disabled={!ed || !!sistema}
                onChange={(ev) => set(i, { tipo: ev.target.value as any })}>
                {vista.tipos_etapa.map((t) => <option key={t} value={t}>{TIPO_ETAPA_LABEL[t] || t}</option>)}
              </select>
              <code className="text-xs text-gray-400 w-32 truncate" title="Clave interna">{e.key}</code>
              <BotonesFila i={i} total={etapas.length} disabled={!ed} puedeBorrar={!sistema}
                onMover={(d) => setEtapas((a) => mover(a, i, d))}
                onBorrar={() => setEtapas((a) => a.filter((_, j) => j !== i))} />
            </div>
          );
        })}
      </div>
      {ed && (
        <button type="button" className="mt-3 text-sm text-blue-600 hover:underline"
          onClick={() => {
            const label = prompt('Nombre de la etapa nueva');
            if (!label?.trim()) return;
            setEtapas((a) => {
              const nueva = { key: claveDe(label, a.map((x) => x.key)), label: label.trim(), color: 'gris', tipo: 'abierta' as const };
              const iGanada = a.findIndex((x) => x.tipo !== 'abierta');
              return iGanada < 0 ? [...a, nueva] : [...a.slice(0, iGanada), nueva, ...a.slice(iGanada)];
            });
          }}>
          + Agregar etapa
        </button>
      )}
      <p className="text-xs text-gray-500 mt-2">Si quitás una etapa que tiene leads, esos leads siguen ahí pero conviene moverlos antes a otra etapa.</p>
      <Pie vista={vista} secciones={['etapas']} valor={() => ({ etapas })} guardar={guardar} />
    </div>
  );
}

// ─── Campos ───

function Campos({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [campos, setCampos] = useState(vista.crm.campos);
  useEffect(() => setCampos(vista.crm.campos), [vista.crm.campos]);
  const ed = vista.puede_editar;
  const set = (i: number, patch: Partial<(typeof campos)[number]>) => setCampos((a) => a.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        Los datos que se piden al cargar un lead y se ven en su ficha. Los obligatorios hay que completarlos en el alta manual
        (los que entran por WhatsApp o formularios nunca se pierden por un dato faltante).
      </p>
      <div className="space-y-2">
        {campos.map((c, i) => (
          <div key={c.key} className="p-3 rounded-lg border border-gray-200 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${input} flex-1 min-w-[160px]`} value={c.label} maxLength={60} disabled={!ed} onChange={(e) => set(i, { label: e.target.value })} />
              <select className="px-2 py-1.5 border border-gray-300 rounded-lg text-sm" value={c.tipo} disabled={!ed || !!c.columna}
                onChange={(e) => set(i, { tipo: e.target.value as any, ...(e.target.value === 'select' && !c.opciones?.length ? { opciones: ['Opción 1'] } : {}) })}>
                {vista.tipos_campo.map((t) => <option key={t} value={t}>{TIPO_CAMPO_LABEL[t] || t}</option>)}
              </select>
              <label className="flex items-center gap-1 text-sm text-gray-700">
                <input type="checkbox" checked={!!c.requerido} disabled={!ed} onChange={(e) => set(i, { requerido: e.target.checked })} /> Obligatorio
              </label>
              <label className="flex items-center gap-1 text-sm text-gray-700" title="Se muestra en la lista de leads">
                <input type="checkbox" checked={!!c.en_lista} disabled={!ed} onChange={(e) => set(i, { en_lista: e.target.checked })} /> En la lista
              </label>
              <BotonesFila i={i} total={campos.length} disabled={!ed}
                onMover={(d) => setCampos((a) => mover(a, i, d))}
                onBorrar={() => setCampos((a) => a.filter((_, j) => j !== i))} />
            </div>
            {c.tipo === 'select' && (
              <input className={input} disabled={!ed} placeholder="Opciones separadas por coma"
                value={(c.opciones || []).join(', ')}
                onChange={(e) => set(i, { opciones: e.target.value.split(',').map((o) => o.trim()).filter(Boolean) })} />
            )}
            <div className="flex items-center gap-2">
              <input className={`${input} flex-1`} disabled={!ed} placeholder="Texto de ayuda (opcional)" maxLength={120}
                value={c.placeholder || ''} onChange={(e) => set(i, { placeholder: e.target.value || undefined })} />
              <code className="text-xs text-gray-400 w-40 truncate" title="Clave interna">{c.columna ? `columna ${c.columna}` : c.key}</code>
            </div>
          </div>
        ))}
      </div>
      {ed && (
        <button type="button" className="mt-3 text-sm text-blue-600 hover:underline"
          onClick={() => {
            const label = prompt('Nombre del campo nuevo (ej. "Zona", "Obra social")');
            if (!label?.trim()) return;
            setCampos((a) => [...a, { key: claveDe(label, a.map((x) => x.key)), label: label.trim(), tipo: 'texto' }]);
          }}>
          + Agregar campo
        </button>
      )}
      <Pie vista={vista} secciones={['campos']} valor={() => ({ campos })} guardar={guardar} />
    </div>
  );
}

// ─── Etiquetas ───

function Etiquetas({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [tags, setTags] = useState(vista.crm.etiquetas);
  useEffect(() => setTags(vista.crm.etiquetas), [vista.crm.etiquetas]);
  const ed = vista.puede_editar;
  const set = (i: number, patch: Partial<(typeof tags)[number]>) => setTags((a) => a.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">La "temperatura" del lead. Los vendedores la marcan en la ficha y se ve en las listas.</p>
      <div className="space-y-2">
        {tags.map((t, i) => (
          <div key={t.key} className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-gray-200">
            <input className="w-16 px-2 py-1.5 border border-gray-300 rounded-lg text-center" value={t.icono || ''} maxLength={8} disabled={!ed}
              onChange={(e) => set(i, { icono: e.target.value })} title="Emoji" />
            <input className={`${input} flex-1 min-w-[140px]`} value={t.label} maxLength={30} disabled={!ed} onChange={(e) => set(i, { label: e.target.value })} />
            <SelectorColor colores={vista.colores} valor={t.color} onChange={(c) => set(i, { color: c })} suave disabled={!ed} />
            <span className={`px-2 py-0.5 rounded-full border text-xs ${colorSuave(t.color)}`}>{t.icono} {t.label}</span>
            <BotonesFila i={i} total={tags.length} disabled={!ed}
              onMover={(d) => setTags((a) => mover(a, i, d))}
              onBorrar={() => setTags((a) => a.filter((_, j) => j !== i))} />
          </div>
        ))}
      </div>
      {ed && (
        <button type="button" className="mt-3 text-sm text-blue-600 hover:underline"
          onClick={() => {
            const label = prompt('Nombre de la etiqueta nueva');
            if (!label?.trim()) return;
            setTags((a) => [...a, { key: claveDe(label, a.map((x) => x.key)), label: label.trim(), color: 'gris', icono: '🏷️' }]);
          }}>
          + Agregar etiqueta
        </button>
      )}
      <Pie vista={vista} secciones={['etiquetas']} valor={() => ({ etiquetas: tags })} guardar={guardar} />
    </div>
  );
}

// ─── Fuentes ───

function Fuentes({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [fuentes, setFuentes] = useState(vista.crm.fuentes);
  useEffect(() => setFuentes(vista.crm.fuentes), [vista.crm.fuentes]);
  const ed = vista.puede_editar;
  const set = (i: number, patch: Partial<(typeof fuentes)[number]>) => setFuentes((a) => a.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        De dónde llegan los leads. Los que entran por el bot quedan como <code>whatsapp</code> y los de formularios como <code>formulario</code>
        (en concesionarias, <code>community</code>).
      </p>
      <div className="space-y-2">
        {fuentes.map((f, i) => (
          <div key={f.key} className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-gray-200">
            <input className="w-16 px-2 py-1.5 border border-gray-300 rounded-lg text-center" value={f.icono || ''} maxLength={8} disabled={!ed}
              onChange={(e) => set(i, { icono: e.target.value })} title="Emoji" />
            <input className={`${input} flex-1 min-w-[140px]`} value={f.label} maxLength={40} disabled={!ed} onChange={(e) => set(i, { label: e.target.value })} />
            <SelectorColor colores={vista.colores} valor={f.color} onChange={(c) => set(i, { color: c })} disabled={!ed} />
            <code className="text-xs text-gray-400 w-28 truncate">{f.key}</code>
            <BotonesFila i={i} total={fuentes.length} disabled={!ed}
              onMover={(d) => setFuentes((a) => mover(a, i, d))}
              onBorrar={() => setFuentes((a) => a.filter((_, j) => j !== i))} />
          </div>
        ))}
      </div>
      {ed && (
        <button type="button" className="mt-3 text-sm text-blue-600 hover:underline"
          onClick={() => {
            const label = prompt('Nombre de la fuente nueva (ej. "Google Ads")');
            if (!label?.trim()) return;
            setFuentes((a) => [...a, { key: claveDe(label, a.map((x) => x.key)), label: label.trim(), color: 'gris', icono: '📣' }]);
          }}>
          + Agregar fuente
        </button>
      )}
      <Pie vista={vista} secciones={['fuentes']} valor={() => ({ fuentes })} guardar={guardar} />
    </div>
  );
}

// ─── Plantillas ───

function Plantillas({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [pls, setPls] = useState(vista.crm.plantillas);
  useEffect(() => setPls(vista.crm.plantillas), [vista.crm.plantillas]);
  const ed = vista.puede_editar;
  const set = (i: number, patch: Partial<(typeof pls)[number]>) => setPls((a) => a.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4">
        Mensajes de WhatsApp listos para mandar desde la ficha del lead. Podés usar
        <code className="mx-1">{'{{nombre}}'}</code><code className="mx-1">{'{{item}}'}</code>
        <code className="mx-1">{'{{vendedor}}'}</code><code className="mx-1">{'{{empresa}}'}</code>.
      </p>
      <div className="space-y-3">
        {pls.map((p, i) => (
          <div key={p.key} className="p-3 rounded-lg border border-gray-200 space-y-2">
            <div className="flex items-center gap-2">
              <input className="w-16 px-2 py-1.5 border border-gray-300 rounded-lg text-center" value={p.emoji || ''} maxLength={8} disabled={!ed}
                onChange={(e) => set(i, { emoji: e.target.value })} />
              <input className={`${input} flex-1`} value={p.nombre} maxLength={60} disabled={!ed} onChange={(e) => set(i, { nombre: e.target.value })} />
              <BotonesFila i={i} total={pls.length} disabled={!ed}
                onMover={(d) => setPls((a) => mover(a, i, d))}
                onBorrar={() => setPls((a) => a.filter((_, j) => j !== i))} />
            </div>
            <textarea className={input} rows={4} maxLength={2000} disabled={!ed} value={p.texto} onChange={(e) => set(i, { texto: e.target.value })} />
          </div>
        ))}
      </div>
      {ed && (
        <button type="button" className="mt-3 text-sm text-blue-600 hover:underline"
          onClick={() => setPls((a) => [...a, { key: claveDe('plantilla', a.map((x) => x.key)), nombre: 'Nueva plantilla', emoji: '💬', texto: 'Hola {{nombre}}! Soy {{vendedor}} de {{empresa}}.' }])}>
          + Agregar plantilla
        </button>
      )}
      <Pie vista={vista} secciones={['plantillas']} valor={() => ({ plantillas: pls })} guardar={guardar} />
    </div>
  );
}

// ─── Prompts ───

function Prompts({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [bot, setBot] = useState(vista.crm.prompt_bot || '');
  const [agente, setAgente] = useState(vista.crm.prompt_agente || '');
  useEffect(() => { setBot(vista.crm.prompt_bot || ''); setAgente(vista.crm.prompt_agente || ''); }, [vista.crm.prompt_bot, vista.crm.prompt_agente]);
  const ed = vista.puede_editar;
  if (!ed) return <p className="text-sm text-gray-600">Solo el dueño o un admin pueden ver y editar los prompts.</p>;
  return (
    <div className="space-y-5">
      <div>
        <label className="block text-sm font-semibold text-gray-800 mb-1">Bot de WhatsApp</label>
        <p className="text-xs text-gray-500 mb-2">
          Cómo atiende el bot a los clientes y qué datos junta antes de cargar el lead. Podés usar <code>{'{{empresa}}'}</code>.
        </p>
        <textarea className={`${input} font-mono`} rows={10} maxLength={8000} value={bot} onChange={(e) => setBot(e.target.value)} />
      </div>
      <div>
        <label className="block text-sm font-semibold text-gray-800 mb-1">Agente IA</label>
        <p className="text-xs text-gray-500 mb-2">
          Contexto del negocio para el agente que hace el seguimiento de los leads (qué es un próximo paso típico, qué no tiene que hacer nunca).
        </p>
        <textarea className={`${input} font-mono`} rows={6} maxLength={4000} value={agente} onChange={(e) => setAgente(e.target.value)} />
      </div>
      <Pie vista={vista} secciones={['prompt_bot', 'prompt_agente']} valor={() => ({ prompt_bot: bot, prompt_agente: agente })} guardar={guardar} />
    </div>
  );
}

// ─── Textos ───

function Textos({ vista, guardar }: { vista: Vista; guardar: Guardar }) {
  const [voc, setVoc] = useState<Record<string, string>>({ ...vista.crm.vocabulario });
  const [rls, setRls] = useState<Record<string, string>>({ ...vista.crm.roles });
  useEffect(() => { setVoc({ ...vista.crm.vocabulario }); setRls({ ...vista.crm.roles }); }, [vista.crm.vocabulario, vista.crm.roles]);
  const ed = vista.puede_editar;
  const clavesVoc = useMemo(() => Object.keys(VOCAB_LABEL), []);
  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-gray-800 mb-2">Vocabulario</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {clavesVoc.map((k) => (
            <div key={k}>
              <label className="block text-xs text-gray-600 mb-1">{VOCAB_LABEL[k]}</label>
              <input className={input} maxLength={40} disabled={!ed} value={voc[k] || ''} onChange={(e) => setVoc((v) => ({ ...v, [k]: e.target.value }))} />
            </div>
          ))}
        </div>
      </div>
      <div>
        <h4 className="text-sm font-semibold text-gray-800 mb-2">Nombres de los roles</h4>
        <p className="text-xs text-gray-500 mb-2">Solo cambia cómo se muestran (ej. "Asesor" en vez de "Vendedor"); los permisos son los mismos.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {Object.keys(ROL_LABEL).map((k) => (
            <div key={k}>
              <label className="block text-xs text-gray-600 mb-1">{ROL_LABEL[k]}</label>
              <input className={input} maxLength={30} disabled={!ed} value={rls[k] || ''} onChange={(e) => setRls((r) => ({ ...r, [k]: e.target.value }))} />
            </div>
          ))}
        </div>
      </div>
      <Pie vista={vista} secciones={['vocabulario', 'roles']}
        valor={() => ({
          vocabulario: Object.fromEntries(Object.entries(voc).filter(([, x]) => x?.trim())),
          roles: Object.fromEntries(Object.entries(rls).filter(([, x]) => x?.trim())),
        })}
        guardar={guardar} />
    </div>
  );
}

function ConsumoIa({ ia }: { ia: NonNullable<Vista['ia']> }) {
  const tokens = ia.tokens_entrada + ia.tokens_salida;
  const fmt = (n: number) => n.toLocaleString('es-AR');
  return (
    <div className={`rounded-xl border p-4 ${ia.bloqueado ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-800">Consumo de IA de {ia.mes}</h3>
        <span className="text-xs text-gray-500">Bot de WhatsApp + Agente IA · costo estimado</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-6 text-sm">
        <div><div className="text-gray-500 text-xs">Gastado</div><div className="font-semibold text-gray-900">US$ {ia.gastado_usd.toFixed(2)}{ia.tope_usd ? ` de ${ia.tope_usd}` : ''}</div></div>
        <div><div className="text-gray-500 text-xs">Tokens</div><div className="font-semibold text-gray-900">{fmt(tokens)}</div></div>
        <div><div className="text-gray-500 text-xs">Respuestas</div><div className="font-semibold text-gray-900">{fmt(ia.llamadas)}</div></div>
      </div>
      {ia.tope_usd && (
        <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
          <div className={`h-full ${ia.bloqueado ? 'bg-red-500' : (ia.porcentaje || 0) > 80 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${ia.porcentaje || 0}%` }} />
        </div>
      )}
      {ia.bloqueado && <p className="mt-2 text-sm text-red-700">Llegaste al tope del mes: la IA queda pausada hasta el mes que viene. Para ampliarlo, hablá con PymeAtenta.</p>}
    </div>
  );
}
