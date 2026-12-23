/**
 * Configuración > Entradas de leads (/api/entradas).
 * Cada entrada es una dirección para un Google Sheet, un Zap, un bot o una landing, con su clave
 * propia y su destino: el reparto general, un vendedor, un equipo o una lista con pesos.
 * La clave se muestra una sola vez (al crear o al generar una nueva).
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';
import { API_BASE } from '../tenant/store';
import { fuentes as fuentesCrm } from '../tenant/crm';
import Dialogo from '../ui/Dialogo';
import { LinkCopiable } from './LinkCopiable';

type Tipo = 'reparto' | 'usuario' | 'equipo' | 'lista';
type Entrada = {
  id: number; slug: string; nombre: string; activo: boolean; conClave: boolean; clavePista: string | null;
  fuente: string; marca: string | null; forma_pago: string | null; destino_tipo: Tipo;
  destino_usuario_id: number | null; destino_lista: { user_id: number; peso: number }[] | null;
  respaldo_usuario_id: number | null; permite_asignado: boolean; dedupe_dias: number;
  path: string; recibidos30: number; ultimo: string | null;
};
type Usuario = { id: number; name: string; active: number | boolean; rol_nombre?: string };
type Envio = { id: number; lead_id: number | null; resultado: string; detalle: string | null; created_at: string; lead_nombre: string | null; asignado: string | null };

const TIPOS: { key: Tipo; label: string; ayuda: string }[] = [
  { key: 'reparto', label: 'Reparto general', ayuda: 'Como cualquier lead nuevo: porcentajes, pausas y equipos de Distribución.' },
  { key: 'usuario', label: 'Un vendedor', ayuda: 'Siempre a la misma persona. Si está pausada, va a su equipo.' },
  { key: 'equipo', label: 'Un equipo', ayuda: 'Entre los vendedores que dependen del líder (por % si el equipo lo tiene armado).' },
  { key: 'lista', label: 'Lista con pesos', ayuda: 'Entre las personas que elijas, según el peso de cada una (ej. 800 / 300 / 250). Si elegís un líder, el lead se reparte en su equipo.' },
];
const urlDe = (path: string) => `${API_BASE.replace(/\/api$/, '')}${path}`;
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none';
const vacia = (): Partial<Entrada> => ({ slug: '', nombre: '', fuente: '', marca: null, destino_tipo: 'reparto', destino_usuario_id: null, destino_lista: [], respaldo_usuario_id: null, permite_asignado: false, dedupe_dias: 0 });

export default function EntradasLeads() {
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [puedeEditar, setPuedeEditar] = useState(false);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<Partial<Entrada> | null>(null);
  const [clave, setClave] = useState<{ entrada: Entrada; clave: string } | null>(null);
  const [log, setLog] = useState<{ entrada: Entrada; envios: Envio[] } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [e, u] = await Promise.all([api.get('/entradas'), api.get('/users')]);
      setEntradas(e.data.entradas);
      setPuedeEditar(!!e.data.puedeEditar);
      setUsuarios((u.data as Usuario[]).filter((x) => x.active));
      setError('');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar las entradas de leads'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const nombreUsuario = (id: number | null) => usuarios.find((u) => u.id === id)?.name || (id ? `#${id}` : '—');
  const destinoTexto = (e: Entrada) => {
    if (e.destino_tipo === 'usuario') return `A ${nombreUsuario(e.destino_usuario_id)}`;
    if (e.destino_tipo === 'equipo') return `Equipo de ${nombreUsuario(e.destino_usuario_id)}`;
    if (e.destino_tipo === 'lista') return (e.destino_lista || []).map((x) => `${nombreUsuario(x.user_id)} (${x.peso})`).join(', ');
    return 'Reparto general';
  };

  const guardar = async () => {
    if (!editando) return;
    try {
      const body = { ...editando };
      if (editando.id) {
        const r = await api.put(`/entradas/${editando.id}`, body);
        setEntradas((l) => (l || []).map((x) => (x.id === editando.id ? r.data.entrada : x)));
        avisar('Entrada guardada');
      } else {
        const r = await api.post('/entradas', body);
        setEntradas((l) => [...(l || []), r.data.entrada]);
        setClave({ entrada: r.data.entrada, clave: r.data.clave });
      }
      setEditando(null);
    } catch (err) {
      avisar(mensajeDeError(err), 'error');
    }
  };

  const nuevaClave = async (e: Entrada) => {
    if (!(await confirmar({ titulo: 'Generar una clave nueva', texto: `La clave actual de "${e.nombre}" deja de funcionar enseguida. Vas a tener que cargar la nueva donde envían los leads.`, confirmarTexto: 'Generar', peligro: true }))) return;
    try {
      const r = await api.post(`/entradas/${e.id}/clave`);
      setClave({ entrada: e, clave: r.data.clave });
      cargar();
    } catch (err) {
      avisar(mensajeDeError(err), 'error');
    }
  };

  const activar = async (e: Entrada) => {
    try {
      const r = await api.put(`/entradas/${e.id}`, { activo: !e.activo });
      setEntradas((l) => (l || []).map((x) => (x.id === e.id ? r.data.entrada : x)));
    } catch (err) {
      avisar(mensajeDeError(err), 'error');
    }
  };

  const borrar = async (e: Entrada) => {
    if (!(await confirmar({ titulo: 'Quitar entrada', texto: e.recibidos30 || e.ultimo ? `"${e.nombre}" ya recibió leads: se desactiva (los leads quedan).` : `Se borra "${e.nombre}".`, confirmarTexto: 'Quitar', peligro: true }))) return;
    try {
      await api.delete(`/entradas/${e.id}`);
      cargar();
    } catch (err) {
      avisar(mensajeDeError(err), 'error');
    }
  };

  const verLog = async (e: Entrada) => {
    try {
      const r = await api.get(`/entradas/${e.id}/log`);
      setLog({ entrada: e, envios: r.data.envios });
    } catch (err) {
      avisar(mensajeDeError(err), 'error');
    }
  };

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!entradas) return <p className="text-sm text-gray-500">Cargando…</p>;

  const fuentesSugeridas = Object.entries(fuentesCrm).map(([k, f]) => ({ k, label: f.label }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-gray-800">Entradas de leads</h3>
          <p className="text-sm text-gray-500 max-w-2xl">
            Una dirección por cada Google Sheet, Zap, bot o landing que manda leads. Cada una tiene su clave
            (va en el encabezado <code>x-api-key</code>) y decide a quién llegan los leads.
          </p>
        </div>
        {puedeEditar && (
          <button type="button" onClick={() => setEditando(vacia())} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
            Nueva entrada
          </button>
        )}
      </div>

      {!entradas.length ? (
        <div className="border border-dashed rounded-xl p-6 text-center text-sm text-gray-500">
          Todavía no hay entradas. {puedeEditar ? 'Creá una por cada planilla, Zap o bot que mande leads.' : ''}
        </div>
      ) : (
        <div className="space-y-2">
          {entradas.map((e) => (
            <div key={e.id} className={`border rounded-xl p-3 sm:p-4 ${e.activo ? 'bg-white' : 'bg-gray-50 opacity-70'}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800">{e.nombre} {!e.activo && <span className="text-xs text-gray-500">(desactivada)</span>}</p>
                  <p className="text-xs text-gray-500">
                    Fuente: {e.fuente}{e.marca ? ` · Marca: ${e.marca}` : ''} · {destinoTexto(e)}
                    {e.dedupe_dias ? ` · no repite el mismo teléfono por ${e.dedupe_dias} días` : ''}
                    {e.permite_asignado ? ' · acepta vendedor/equipo en el envío' : ''}
                  </p>
                  <p className="text-xs text-gray-500">
                    {e.recibidos30} lead{e.recibidos30 === 1 ? '' : 's'} en 30 días{e.ultimo ? ` · último envío ${new Date(e.ultimo).toLocaleString('es-AR')}` : ' · todavía no recibió nada'}
                    {e.conClave ? ` · clave …${e.clavePista || ''}` : ' · sin clave (pública)'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => verLog(e)} className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50">Envíos</button>
                  {puedeEditar && <>
                    <button type="button" onClick={() => setEditando(e)} className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50">Editar</button>
                    <button type="button" onClick={() => nuevaClave(e)} className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50">Clave nueva</button>
                    <button type="button" onClick={() => activar(e)} className="px-2.5 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50">{e.activo ? 'Desactivar' : 'Activar'}</button>
                    <button type="button" onClick={() => borrar(e)} className="px-2.5 py-1 text-xs rounded-lg border border-red-200 text-red-700 hover:bg-red-50">Quitar</button>
                  </>}
                </div>
              </div>
              <div className="mt-2"><LinkCopiable link={urlDe(e.path)} /></div>
            </div>
          ))}
        </div>
      )}

      {editando && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-2 sm:p-4" onClick={() => setEditando(null)}>
          <Dialogo onClose={() => setEditando(null)} etiqueta={editando.id ? 'Editar entrada' : 'Nueva entrada'}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-white p-4 sm:p-5 shadow-xl space-y-3" onClick={(ev) => ev.stopPropagation()}>
            <h2 className="text-lg font-semibold text-gray-900">{editando.id ? 'Editar entrada' : 'Nueva entrada'}</h2>
            <label className="block text-sm">Nombre
              <input className={input} value={editando.nombre || ''} onChange={(ev) => setEditando({ ...editando, nombre: ev.target.value })} placeholder="Planilla Fast Leads Ricci" />
            </label>
            <label className="block text-sm">Identificador (va en la dirección)
              <input className={input} value={editando.slug || ''} onChange={(ev) => setEditando({ ...editando, slug: ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="sheets-ricci" />
            </label>
            <label className="block text-sm">Fuente de los leads
              <input className={input} list="fuentes-entrada" value={editando.fuente || ''} onChange={(ev) => setEditando({ ...editando, fuente: ev.target.value })} placeholder="Fast Leads" />
              <datalist id="fuentes-entrada">{fuentesSugeridas.map((f) => <option key={f.k} value={f.k}>{f.label}</option>)}</datalist>
            </label>
            <label className="block text-sm">Marca si el envío no la trae (opcional)
              <input className={input} value={editando.marca || ''} onChange={(ev) => setEditando({ ...editando, marca: ev.target.value || null })} placeholder="Vacío: se detecta por el modelo" />
            </label>
            <fieldset className="space-y-1.5">
              <legend className="text-sm">¿A quién llegan?</legend>
              {TIPOS.map((t) => (
                <label key={t.key} className="flex items-start gap-2 text-sm">
                  <input type="radio" name="destino" checked={editando.destino_tipo === t.key} onChange={() => setEditando({ ...editando, destino_tipo: t.key })} className="mt-1" />
                  <span><span className="font-medium">{t.label}</span><span className="block text-xs text-gray-500">{t.ayuda}</span></span>
                </label>
              ))}
            </fieldset>
            {(editando.destino_tipo === 'usuario' || editando.destino_tipo === 'equipo') && (
              <label className="block text-sm">{editando.destino_tipo === 'usuario' ? 'Vendedor' : 'Líder del equipo'}
                <select className={input} value={editando.destino_usuario_id ?? ''} onChange={(ev) => setEditando({ ...editando, destino_usuario_id: ev.target.value ? Number(ev.target.value) : null })}>
                  <option value="">Elegí…</option>
                  {usuarios.map((u) => <option key={u.id} value={u.id}>{u.name}{u.rol_nombre ? ` (${u.rol_nombre})` : ''}</option>)}
                </select>
              </label>
            )}
            {editando.destino_tipo === 'lista' && (
              <div className="space-y-2">
                {(editando.destino_lista || []).map((x, i) => (
                  <div key={i} className="flex gap-2">
                    <select aria-label="Usuario" className={input} value={x.user_id} onChange={(ev) => {
                      const l = [...(editando.destino_lista || [])]; l[i] = { ...x, user_id: Number(ev.target.value) }; setEditando({ ...editando, destino_lista: l });
                    }}>
                      {usuarios.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <input aria-label="Peso" type="number" min={1} className="w-24 px-2 py-2 border border-gray-300 rounded-lg text-sm" value={x.peso} onChange={(ev) => {
                      const l = [...(editando.destino_lista || [])]; l[i] = { ...x, peso: Number(ev.target.value) }; setEditando({ ...editando, destino_lista: l });
                    }} />
                    <button type="button" aria-label="Quitar de la lista" className="px-2 text-red-600" onClick={() => setEditando({ ...editando, destino_lista: (editando.destino_lista || []).filter((_, j) => j !== i) })}>✕</button>
                  </div>
                ))}
                <button type="button" disabled={!usuarios.length} className="text-sm text-blue-700 hover:underline"
                  onClick={() => setEditando({ ...editando, destino_lista: [...(editando.destino_lista || []), { user_id: usuarios[0].id, peso: 100 }] })}>
                  + Agregar persona
                </button>
              </div>
            )}
            <label className="block text-sm">Si nadie puede recibir (todos pausados o sin la marca), a
              <select className={input} value={editando.respaldo_usuario_id ?? ''} onChange={(ev) => setEditando({ ...editando, respaldo_usuario_id: ev.target.value ? Number(ev.target.value) : null })}>
                <option value="">El reparto general</option>
                {usuarios.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </label>
            <label className="block text-sm">No repetir el mismo teléfono durante (días, 0 = no controla)
              <input type="number" min={0} max={365} className={input} value={editando.dedupe_dias ?? 0} onChange={(ev) => setEditando({ ...editando, dedupe_dias: Number(ev.target.value) })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!editando.permite_asignado} onChange={(ev) => setEditando({ ...editando, permite_asignado: ev.target.checked })} />
              Acepta que el envío indique el vendedor o el equipo (bots de WhatsApp, ruleta)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditando(null)} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cancelar</button>
              <button type="button" onClick={guardar} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700">Guardar</button>
            </div>
          </Dialogo>
        </div>
      )}

      {clave && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4" onClick={() => setClave(null)}>
          <Dialogo onClose={() => setClave(null)} etiqueta="Clave de la entrada" className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl space-y-3" onClick={(ev) => ev.stopPropagation()}>
            <h2 className="text-lg font-semibold text-gray-900">Clave de “{clave.entrada.nombre}”</h2>
            <p className="text-sm text-gray-600">Copiala ahora: no se vuelve a mostrar. Va en el encabezado <code>x-api-key</code> del envío.</p>
            <LinkCopiable link={clave.clave} />
            <p className="text-sm text-gray-600">Dirección:</p>
            <LinkCopiable link={urlDe(clave.entrada.path)} />
            <div className="flex justify-end"><button type="button" onClick={() => setClave(null)} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Listo</button></div>
          </Dialogo>
        </div>
      )}

      {log && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-2 sm:p-4" onClick={() => setLog(null)}>
          <Dialogo onClose={() => setLog(null)} etiqueta="Envíos de la entrada" className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-4 sm:p-5 shadow-xl space-y-3" onClick={(ev) => ev.stopPropagation()}>
            <h2 className="text-lg font-semibold text-gray-900">Envíos de “{log.entrada.nombre}”</h2>
            {!log.envios.length ? <p className="text-sm text-gray-500">Todavía no recibió nada.</p> : (
              <ul className="divide-y text-sm">
                {log.envios.map((v) => (
                  <li key={v.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span><span className={`font-medium ${v.resultado === 'error' ? 'text-red-700' : v.resultado === 'duplicado' ? 'text-amber-700' : 'text-green-700'}`}>{v.resultado}</span>
                      {v.lead_nombre ? ` · ${v.lead_nombre}` : ''}{v.asignado ? ` → ${v.asignado}` : ''}{v.detalle ? ` · ${v.detalle}` : ''}</span>
                    <span className="text-xs text-gray-500">{new Date(v.created_at).toLocaleString('es-AR')}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex justify-end"><button type="button" onClick={() => setLog(null)} className="px-4 py-2 text-sm rounded-lg border border-gray-300 hover:bg-gray-50">Cerrar</button></div>
          </Dialogo>
        </div>
      )}
    </div>
  );
}
