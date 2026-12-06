/**
 * Panel superadmin > tenant > IA: prendida/apagada, modelo, cupo mensual,
 * paquetes extra, consumo del mes (con costo) y prompts del bot y del agente.
 * El dueño del tenant ve su consumo en el CRM pero no puede cambiar nada de esto.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Button, Card, Field, Input, Select, Textarea, Aviso, Confirmar, fecha, toast } from './ui';
import type { Paquete } from './IA';
import { usd, plata } from './formato';

interface EstadoIA {
  activa: boolean; mes: string; cupo: number; cupo_plan: number; cupo_origen: 'plan' | 'propio'; extra: number;
  usadas: number; restantes: number; porcentaje: number; permitido: boolean; motivo: string | null; gastado_usd: number;
}
interface Detalle {
  estado: EstadoIA;
  plan: { nombre: string; ia_respuestas_mes: number; precio_mensual: number };
  config: { activa: boolean; modelo: string | null; proveedor: string | null; cupo_mensual: number | null };
  prompts: { prompt_bot: string; prompt_agente: string; propio_bot: boolean; propio_agente: boolean };
  info_negocio: Record<string, string>;
  paquetes: { id: number; mes: string; respuestas: number; precio: number; nota: string | null; creado_por: string | null; created_at: string }[];
  modelos: string[];
}

const MOTIVO: Record<string, string> = {
  apagada: 'IA apagada', cupo: 'Cupo agotado: el bot deriva a una persona', tope_global: 'En pausa por el tope global', tope_usd: 'Tope en USD alcanzado',
};
const INFO: [string, string][] = [['horarios', 'Horarios'], ['precios', 'Precios'], ['productos', 'Productos y servicios'], ['otros', 'Otros datos']];

export default function TenantIA({ t }: { t: Tenant }) {
  const [d, setD] = useState<Detalle | null>(null);
  const [ajustes, setAjustes] = useState<{ ia_paquetes: Paquete[]; moneda: string } | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    Promise.all([sa.get(`/tenants/${t.id}/ia`), sa.get('/ia')])
      .then(([a, b]) => { setD(a.data); setAjustes(b.data.ajustes); setError(''); })
      .catch((e) => setError(errorDe(e)));
  }, [t.id]);
  useEffect(cargar, [cargar]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d || !ajustes) return <p className="text-sm text-slate-500">Cargando…</p>;
  const e = d.estado;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card titulo={`Consumo de ${e.mes}`}>
        <div className="space-y-3 text-sm">
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-slate-900">{e.usadas.toLocaleString('es-AR')}</span>
            <span className="text-slate-500 pb-1">de {e.cupo.toLocaleString('es-AR')} respuestas</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={e.porcentaje} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${e.porcentaje >= 100 ? 'bg-red-500' : e.porcentaje >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, e.porcentaje)}%` }} />
          </div>
          <div className="text-slate-600">
            {e.cupo_origen === 'propio' ? 'Cupo propio' : `Cupo del plan ${d.plan.nombre}`}: {e.cupo_plan.toLocaleString('es-AR')}
            {e.extra ? ` + ${e.extra.toLocaleString('es-AR')} extra` : ''} · Costo real: <b>{usd(e.gastado_usd, 4)}</b>
          </div>
          {!e.permitido && e.motivo && <Aviso tipo="error">{MOTIVO[e.motivo] || e.motivo}</Aviso>}
        </div>
      </Card>
      <Control t={t} d={d} onGuardado={cargar} />
      <Paquetes t={t} d={d} catalogo={ajustes.ia_paquetes} moneda={ajustes.moneda} onGuardado={cargar} />
      <Card titulo="Información del negocio (la carga el dueño)">
        {INFO.some(([k]) => d.info_negocio[k]) ? (
          <dl className="space-y-2 text-sm">
            {INFO.filter(([k]) => d.info_negocio[k]).map(([k, l]) => (
              <div key={k}><dt className="text-xs text-slate-500">{l}</dt><dd className="whitespace-pre-wrap text-slate-800">{d.info_negocio[k]}</dd></div>
            ))}
          </dl>
        ) : <p className="text-sm text-slate-500">El dueño todavía no cargó horarios, precios ni productos. Lo hace desde su CRM en Configuración &gt; IA.</p>}
      </Card>
      <Prompts t={t} d={d} onGuardado={cargar} />
    </div>
  );
}

function Control({ t, d, onGuardado }: { t: Tenant; d: Detalle; onGuardado: () => void }) {
  const [f, setF] = useState({
    modelo: d.config.modelo || '', proveedor: d.config.proveedor || '',
    cupo: d.config.cupo_mensual === null ? '' : String(d.config.cupo_mensual),
  });
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState('');

  const patch = async (cambios: Record<string, unknown>, ok: string) => {
    setGuardando(true);
    setError('');
    try {
      await sa.patch(`/tenants/${t.id}/ia`, cambios);
      toast(ok);
      onGuardado();
    } catch (e) {
      setError(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };
  const guardar = () => {
    const cupo = f.cupo.trim() === '' ? null : Number(f.cupo);
    if (cupo !== null && (!Number.isInteger(cupo) || cupo < 0)) return setError('El cupo tiene que ser un número entero (vacío = el del plan)');
    if (f.modelo && !/^[a-z0-9][a-z0-9.:_-]{1,59}$/i.test(f.modelo)) return setError('Nombre de modelo inválido');
    patch({ modelo: f.modelo || null, proveedor: f.proveedor || null, cupo_mensual: cupo }, 'Configuración de IA guardada');
  };
  const activa = d.config.activa;

  return (
    <Card titulo="Control" accion={
      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${activa ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>{activa ? 'Prendida' : 'Apagada'}</span>
    }>
      <div className="space-y-4">
        <Button variante={activa ? 'peligro' : 'primario'} disabled={guardando} onClick={() => (activa ? setConfirmar(true) : patch({ activa: true }, 'IA prendida'))}>
          {activa ? 'Apagar la IA' : 'Prender la IA'}
        </Button>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Proveedor" ayuda="Automático = según la key cargada o la global">
            <Select value={f.proveedor} onChange={(e) => setF({ ...f, proveedor: e.target.value })}>
              <option value="">Automático</option><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option>
            </Select>
          </Field>
          <Field label="Modelo" ayuda="Lo usan el agente y el bot. Vacío = el default">
            <Input list={`modelos-${t.id}`} value={f.modelo} onChange={(e) => setF({ ...f, modelo: e.target.value })} placeholder="gpt-4o-mini" />
            <datalist id={`modelos-${t.id}`}>{d.modelos.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field label="Cupo mensual de respuestas" ayuda={`Vacío = el del plan (${d.plan.ia_respuestas_mes.toLocaleString('es-AR')})`}>
            <Input type="number" min="0" step="1" inputMode="numeric" value={f.cupo} onChange={(e) => setF({ ...f, cupo: e.target.value })} />
          </Field>
        </div>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Button variante="secundario" onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
      </div>
      <Confirmar abierto={confirmar} titulo="¿Apagar la IA de este tenant?" peligro confirmarTexto="Apagar"
        texto="El bot deja de responder con IA: manda el mensaje de derivación y pasa cada conversación a una persona del equipo. El agente del CRM se detiene."
        onCancelar={() => setConfirmar(false)} onConfirmar={() => { setConfirmar(false); patch({ activa: false }, 'IA apagada'); }} />
    </Card>
  );
}

function Paquetes({ t, d, catalogo, moneda, onGuardado }: { t: Tenant; d: Detalle; catalogo: Paquete[]; moneda: string; onGuardado: () => void }) {
  const [f, setF] = useState({ respuestas: catalogo[0] ? String(catalogo[0].respuestas) : '', precio: catalogo[0] ? String(catalogo[0].precio) : '', nota: '' });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const habilitar = async () => {
    setError('');
    const respuestas = Number(f.respuestas);
    const precio = Number(f.precio || 0);
    if (!Number.isInteger(respuestas) || respuestas < 1) return setError('Poné cuántas respuestas habilitás');
    if (!Number.isFinite(precio) || precio < 0) return setError('Precio inválido');
    setGuardando(true);
    try {
      await sa.post(`/tenants/${t.id}/ia/paquetes`, { respuestas, precio, nota: f.nota.trim() || null });
      toast(`Habilitaste ${respuestas} respuestas para ${d.estado.mes}`);
      setF({ ...f, nota: '' });
      onGuardado();
    } catch (e) {
      setError(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Card titulo="Paquetes extra">
      <p className="text-sm text-slate-500 mb-3">Valen para el mes en curso ({d.estado.mes}). Se cobran aparte: acá solo se habilitan.</p>
      {catalogo.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {catalogo.map((p) => (
            <button key={p.respuestas} type="button" onClick={() => setF({ ...f, respuestas: String(p.respuestas), precio: String(p.precio) })}
              className="text-xs px-2 py-1 rounded-full border border-slate-300 hover:bg-slate-50">
              {p.respuestas.toLocaleString('es-AR')} · {plata(p.precio, moneda)}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Respuestas"><Input type="number" min="1" step="1" inputMode="numeric" value={f.respuestas} onChange={(e) => setF({ ...f, respuestas: e.target.value })} /></Field>
        <Field label={`Precio (${moneda})`}><Input type="number" min="0" step="any" inputMode="decimal" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} /></Field>
        <Field label="Nota"><Input value={f.nota} maxLength={300} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Opcional" /></Field>
      </div>
      {error && <div className="mt-3"><Aviso tipo="error">{error}</Aviso></div>}
      <div className="mt-3"><Button onClick={habilitar} disabled={guardando}>{guardando ? 'Habilitando…' : 'Habilitar paquete'}</Button></div>
      {d.paquetes.length > 0 ? (
        <ul className="mt-4 divide-y divide-slate-100 text-sm">
          {d.paquetes.map((p) => (
            <li key={p.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span>{p.mes} · <b>{p.respuestas.toLocaleString('es-AR')}</b> respuestas · {plata(p.precio, moneda)}{p.nota ? ` · ${p.nota}` : ''}</span>
              <span className="text-xs text-slate-500">{p.creado_por || '—'} · {fecha(p.created_at)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-slate-500">Todavía no le habilitaste paquetes.</p>}
    </Card>
  );
}

function Prompts({ t, d, onGuardado }: { t: Tenant; d: Detalle; onGuardado: () => void }) {
  const [f, setF] = useState({ prompt_bot: d.prompts.prompt_bot, prompt_agente: d.prompts.prompt_agente });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const enviar = async (cambios: Record<string, string | null>, ok: string) => {
    setGuardando(true);
    setError('');
    try {
      await sa.patch(`/tenants/${t.id}/ia`, cambios);
      toast(ok);
      onGuardado();
    } catch (e) {
      setError(errorDe(e));
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Card titulo="Prompts" className="lg:col-span-2">
      <p className="text-sm text-slate-500 mb-3">Base del bot de WhatsApp y del agente del CRM. Podés usar {'{empresa}'}, {'{item}'} y {'{pais}'}. La información del negocio que carga el dueño se agrega sola.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {(['prompt_bot', 'prompt_agente'] as const).map((k) => (
          <div key={k} className="space-y-2">
            <Field label={k === 'prompt_bot' ? `Bot de WhatsApp${d.prompts.propio_bot ? ' (propio)' : ' (plantilla del rubro)'}` : `Agente del CRM${d.prompts.propio_agente ? ' (propio)' : ' (plantilla del rubro)'}`}>
              <Textarea rows={10} maxLength={12000} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button variante="secundario" disabled={guardando || !f[k].trim()} onClick={() => enviar({ [k]: f[k] }, 'Prompt guardado')}>Guardar</Button>
              {(k === 'prompt_bot' ? d.prompts.propio_bot : d.prompts.propio_agente) && (
                <Button variante="fantasma" disabled={guardando} onClick={() => enviar({ [k]: null }, 'Volvió a la plantilla del rubro')}>Volver a la plantilla</Button>
              )}
            </div>
          </div>
        ))}
      </div>
      {error && <div className="mt-3"><Aviso tipo="error">{error}</Aviso></div>}
    </Card>
  );
}
