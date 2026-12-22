/**
 * Roles y permisos (dueño y admin; permiso roles.ver para mirar, roles.crear/editar/eliminar para cambiar).
 * Cada CRM tiene sus roles: crear (de cero o duplicando), renombrar, color, orden, de quién depende,
 * qué leads ve, si recibe leads del reparto y permisos por módulo. Desactivar o eliminar un rol con
 * usuarios pide a qué rol pasarlos. El dueño solo se renombra.
 * El backend valida todo (nadie da permisos que no tiene); acá solo se ordena la pantalla.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Shield, Trash2, Power, Save, X, Users } from 'lucide-react';
import { api } from '../api';
import Dialogo from '../ui/Dialogo';
import { avisar, mensajeDeError } from '../ui/avisos';
import {
  OWNER_ID, puede, alcanceDe, esOwner, setRoles,
  type Alcance, type Catalogo, type ConRol, type Permisos, type RolInfo,
} from '../permisos';

const ALCANCES: { v: Alcance; label: string; ayuda: string }[] = [
  { v: 'propios', label: 'Solo los suyos', ayuda: 'Ve los leads asignados a él' },
  { v: 'equipo', label: 'Los de su equipo', ayuda: 'Ve los suyos y los de la gente que depende de él' },
  { v: 'todos', label: 'Todos', ayuda: 'Ve todos los leads del CRM' },
];
const NOMBRE_ACCION: Record<string, string> = {
  ver: 'Ver', crear: 'Crear', editar: 'Editar', eliminar: 'Eliminar', exportar: 'Exportar', reasignar: 'Reasignar', aprobar: 'Aprobar',
};
const RANGO: Record<Alcance, number> = { propios: 0, equipo: 1, todos: 2 };

type Borrador = {
  id?: number;
  nombre: string;
  color: string;
  depende_de: number | null;
  alcance: Alcance;
  recibe_leads: boolean;
  permisos: Permisos;
  copiar_de?: number;
};

const vacio = (): Borrador => ({ nombre: '', color: '#64748B', depende_de: null, alcance: 'propios', recibe_leads: false, permisos: {} });

export default function RolesPermisos({ yo, onCambio }: { yo: ConRol | null; onCambio?: () => void }) {
  const [lista, setLista] = useState<RolInfo[] | null>(null);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState<Borrador | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [quitar, setQuitar] = useState<{ rol: RolInfo; modo: 'eliminar' | 'desactivar' } | null>(null);
  const [moverA, setMoverA] = useState<number | ''>('');

  const puedeCrear = puede(yo, 'roles', 'crear');
  const puedeEditar = puede(yo, 'roles', 'editar');
  const puedeEliminar = puede(yo, 'roles', 'eliminar');

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/roles');
      setLista(r.data.roles || []);
      setRoles(r.data.roles || []);
      setCatalogo(r.data.catalogo || null);
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudieron cargar los roles.'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const porId = useMemo(() => new Map((lista || []).map((r) => [r.id, r])), [lista]);
  const miRol = yo?.role_id != null ? porId.get(Number(yo.role_id)) : undefined;

  /** Lo mismo que valida el backend, para no ofrecer lo que va a rebotar. */
  const tengo = (m: string, a: string) => puede(yo, m, a);
  const puedoTocar = (r: RolInfo) => {
    if (r.id === OWNER_ID) return esOwner(yo);
    if (esOwner(yo)) return true;
    if (Number(yo?.role_id) === r.id) return false; // no se edita el propio rol
    if (RANGO[r.alcance] > RANGO[alcanceDe(yo)]) return false;
    return Object.entries(r.permisos || {}).every(([m, acc]) => acc.every((a) => tengo(m, a)));
  };

  const hecho = async (msg: string) => {
    avisar(msg, 'ok');
    await cargar();
    onCambio?.();
  };

  const abrirNuevo = () => setEditando({ ...vacio(), depende_de: miRol && !esOwner(yo) ? miRol.id : null });
  const abrirDuplicar = (r: RolInfo) => setEditando({
    nombre: `${r.nombre} (copia)`, color: r.color, depende_de: r.id === OWNER_ID ? OWNER_ID : r.depende_de,
    alcance: r.alcance, recibe_leads: !!r.recibe_leads, permisos: JSON.parse(JSON.stringify(r.permisos || {})), copiar_de: r.id,
  });
  const abrirEditar = (r: RolInfo) => setEditando({
    id: r.id, nombre: r.nombre, color: r.color, depende_de: r.depende_de, alcance: r.alcance,
    recibe_leads: !!r.recibe_leads, permisos: JSON.parse(JSON.stringify(r.permisos || {})),
  });

  const guardar = async () => {
    if (!editando || guardando) return;
    const nombre = editando.nombre.trim();
    if (!nombre) return avisar('Poné un nombre para el rol', 'error');
    setGuardando(true);
    try {
      const soloNombre = editando.id === OWNER_ID;
      const cuerpo = soloNombre
        ? { nombre, color: editando.color }
        : { nombre, color: editando.color, depende_de: editando.depende_de, alcance: editando.alcance, recibe_leads: editando.recibe_leads, permisos: editando.permisos };
      if (editando.id) await api.put(`/roles/${editando.id}`, cuerpo);
      else await api.post('/roles', cuerpo);
      setEditando(null);
      await hecho(editando.id ? 'Rol guardado. Ya vale para todos sus usuarios.' : 'Rol creado');
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo guardar el rol.'), 'error');
    } finally {
      setGuardando(false);
    }
  };

  const mover = async (r: RolInfo, delta: number) => {
    if (!lista) return;
    const orden = lista.map((x) => x.id);
    const i = orden.indexOf(r.id);
    const j = i + delta;
    if (j < 1 || j >= orden.length) return; // el dueño queda primero
    [orden[i], orden[j]] = [orden[j], orden[i]];
    try {
      await api.put('/roles/orden', { ids: orden });
      await hecho('Orden guardado');
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo cambiar el orden.'), 'error');
    }
  };

  const activar = async (r: RolInfo) => {
    try {
      await api.post(`/roles/${r.id}/activo`, { activo: true });
      await hecho(`${r.nombre} está activo otra vez`);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo activar el rol.'), 'error');
    }
  };

  const confirmarQuitar = async () => {
    if (!quitar) return;
    const conUsuarios = (quitar.rol.usuarios || 0) > 0;
    if (conUsuarios && !moverA) return avisar('Elegí a qué rol pasan sus usuarios', 'error');
    try {
      const cuerpo = conUsuarios ? { mover_a: Number(moverA) } : {};
      const r = quitar.modo === 'eliminar'
        ? await api.delete(`/roles/${quitar.rol.id}`, { data: cuerpo })
        : await api.post(`/roles/${quitar.rol.id}/activo`, { activo: false, ...cuerpo });
      const n = r.data?.usuarios_movidos || 0;
      setQuitar(null);
      setMoverA('');
      await hecho(`${quitar.modo === 'eliminar' ? 'Rol eliminado' : 'Rol desactivado'}${n ? `: ${n} ${n === 1 ? 'usuario pasó' : 'usuarios pasaron'} a ${porId.get(Number(moverA))?.nombre || 'otro rol'}` : ''}`);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo completar.'), 'error');
    }
  };

  if (error) {
    return (
      <div className="rounded-xl bg-white p-6 shadow">
        <p className="mb-3 text-red-700">{error}</p>
        <button onClick={cargar} className="rounded-lg border px-4 py-2 text-sm hover:bg-gray-50">Reintentar</button>
      </div>
    );
  }
  if (!lista) return <div className="rounded-xl bg-white p-6 text-gray-500 shadow" role="status">Cargando roles…</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold text-gray-800 sm:text-3xl"><Shield className="h-7 w-7" /> Roles y permisos</h2>
          <p className="mt-1 text-sm text-gray-600">Los cambios valen enseguida para todos los usuarios del rol, sin volver a entrar, y quedan en Auditoría.</p>
        </div>
        {puedeCrear && (
          <button onClick={abrirNuevo} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
            <Plus size={18} /> Nuevo rol
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl bg-white shadow">
        <ul className="divide-y divide-gray-100">
          {lista.map((r, idx) => {
            const jefe = r.depende_de ? porId.get(r.depende_de) : undefined;
            const tocable = puedoTocar(r);
            return (
              <li key={r.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${r.activo ? '' : 'bg-gray-50 opacity-70'}`}>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-1 h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: r.color }} aria-hidden />
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">
                      {r.nombre}
                      {r.id === OWNER_ID && <span className="ml-2 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">Dueño de la cuenta</span>}
                      {!r.activo && <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Desactivado</span>}
                    </p>
                    <p className="text-sm text-gray-600">
                      {ALCANCES.find((a) => a.v === r.alcance)?.ayuda}
                      {r.recibe_leads ? ' · Recibe leads del reparto' : ''}
                      {jefe ? ` · Depende de ${jefe.nombre}` : ''}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500"><Users size={12} /> {r.usuarios_activos ?? r.usuarios ?? 0} {(r.usuarios_activos ?? r.usuarios ?? 0) === 1 ? 'usuario' : 'usuarios'}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {puedeEditar && r.id !== OWNER_ID && (
                    <>
                      <button onClick={() => mover(r, -1)} disabled={idx <= 1} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label={`Subir ${r.nombre}`} title="Subir"><ArrowUp size={16} /></button>
                      <button onClick={() => mover(r, 1)} disabled={idx >= lista.length - 1} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label={`Bajar ${r.nombre}`} title="Bajar"><ArrowDown size={16} /></button>
                    </>
                  )}
                  {puedeEditar && tocable && (
                    <button onClick={() => abrirEditar(r)} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-gray-50">{r.id === OWNER_ID ? 'Renombrar' : 'Editar'}</button>
                  )}
                  {puedeCrear && r.id !== OWNER_ID && tocable && (
                    <button onClick={() => abrirDuplicar(r)} className="rounded p-2 text-gray-600 hover:bg-gray-100" aria-label={`Duplicar ${r.nombre}`} title="Duplicar"><Copy size={16} /></button>
                  )}
                  {puedeEditar && r.id !== OWNER_ID && tocable && (r.activo ? (
                    <button onClick={() => { setQuitar({ rol: r, modo: 'desactivar' }); setMoverA(''); }} className="rounded p-2 text-amber-600 hover:bg-amber-50" aria-label={`Desactivar ${r.nombre}`} title="Desactivar"><Power size={16} /></button>
                  ) : (
                    <button onClick={() => activar(r)} className="rounded-lg border border-green-300 px-3 py-1.5 text-sm text-green-700 hover:bg-green-50">Activar</button>
                  ))}
                  {puedeEliminar && r.id !== OWNER_ID && tocable && (
                    <button onClick={() => { setQuitar({ rol: r, modo: 'eliminar' }); setMoverA(''); }} className="rounded p-2 text-red-600 hover:bg-red-50" aria-label={`Eliminar ${r.nombre}`} title="Eliminar"><Trash2 size={16} /></button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {editando && catalogo && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <Dialogo onClose={() => setEditando(null)} etiqueta={editando.id ? 'Editar rol' : 'Nuevo rol'} className="flex max-h-[95vh] w-full max-w-3xl flex-col rounded-t-2xl bg-white sm:rounded-2xl">
            <div className="flex items-center justify-between border-b p-4">
              <h3 className="text-lg font-semibold">{editando.id === OWNER_ID ? 'Renombrar el rol de dueño' : editando.id ? 'Editar rol' : editando.copiar_de ? 'Duplicar rol' : 'Nuevo rol'}</h3>
              <button onClick={() => setEditando(null)} className="rounded p-1 hover:bg-gray-100" aria-label="Cerrar"><X size={20} /></button>
            </div>
            <div className="space-y-5 overflow-y-auto p-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-gray-700">Nombre</span>
                  <input value={editando.nombre} maxLength={40} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} className="w-full rounded-lg border px-3 py-2" autoFocus />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-gray-700">Color</span>
                  <input type="color" value={editando.color} onChange={(e) => setEditando({ ...editando, color: e.target.value })} className="h-10 w-20 cursor-pointer rounded border" />
                </label>
              </div>

              {editando.id !== OWNER_ID && (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Depende de</span>
                      <select value={editando.depende_de ?? ''} onChange={(e) => setEditando({ ...editando, depende_de: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-lg border px-3 py-2">
                        <option value="">Nadie (arriba de todo)</option>
                        {lista.filter((r) => r.activo && r.id !== editando.id).map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                      </select>
                      <span className="mt-1 block text-xs text-gray-500">Arma la cadena: vendedor → supervisor → gerente.</span>
                    </label>
                    <fieldset className="text-sm">
                      <legend className="mb-1 font-medium text-gray-700">Qué leads ve</legend>
                      <div className="space-y-1">
                        {ALCANCES.map((a) => {
                          const prohibido = !esOwner(yo) && RANGO[a.v] > RANGO[alcanceDe(yo)];
                          return (
                            <label key={a.v} className={`flex items-center gap-2 ${prohibido ? 'opacity-40' : ''}`}>
                              <input type="radio" name="alcance" checked={editando.alcance === a.v} disabled={prohibido} onChange={() => setEditando({ ...editando, alcance: a.v })} />
                              {a.label}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>

                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5" checked={editando.recibe_leads} onChange={(e) => setEditando({ ...editando, recibe_leads: e.target.checked })} />
                    <span><span className="font-medium text-gray-700">Recibe leads en el reparto automático</span><span className="block text-xs text-gray-500">Entra en el round robin de su equipo.</span></span>
                  </label>

                  <div>
                    <p className="mb-2 text-sm font-medium text-gray-700">Permisos</p>
                    <div className="overflow-x-auto rounded-lg border">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                          <tr>
                            <th className="px-3 py-2 text-left">Módulo</th>
                            {catalogo.acciones.map((a) => <th key={a} className="px-2 py-2 text-center">{NOMBRE_ACCION[a] || a}</th>)}
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {catalogo.modulos.map((m) => (
                            <tr key={m.key}>
                              <td className="whitespace-nowrap px-3 py-2 text-gray-800">{m.nombre}</td>
                              {catalogo.acciones.map((a) => {
                                if (!m.acciones.includes(a)) return <td key={a} className="px-2 py-2 text-center text-gray-300">—</td>;
                                const marcado = !!editando.permisos[m.key]?.includes(a);
                                const sinPermiso = !tengo(m.key, a);
                                const ayuda = catalogo.ayuda[`${m.key}.${a}`] || `${NOMBRE_ACCION[a] || a} · ${m.nombre}`;
                                return (
                                  <td key={a} className="px-2 py-2 text-center">
                                    <input
                                      type="checkbox"
                                      aria-label={ayuda}
                                      title={sinPermiso ? 'No podés dar un permiso que no tenés' : ayuda}
                                      checked={marcado}
                                      disabled={sinPermiso && !marcado}
                                      onChange={(e) => {
                                        const actual = new Set(editando.permisos[m.key] || []);
                                        if (e.target.checked) { actual.add(a); if (a !== 'ver') actual.add('ver'); } else { actual.delete(a); if (a === 'ver') actual.clear(); }
                                        const permisos = { ...editando.permisos, [m.key]: m.acciones.filter((x) => actual.has(x)) };
                                        if (!permisos[m.key].length) delete permisos[m.key];
                                        setEditando({ ...editando, permisos });
                                      }}
                                      className="h-4 w-4"
                                    />
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">Marcar cualquier acción marca también "Ver". Los permisos se controlan en el servidor, no solo escondiendo botones.</p>
                  </div>
                </>
              )}
            </div>
            <div className="flex gap-3 border-t p-4">
              <button onClick={guardar} disabled={guardando} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50">
                <Save size={16} /> {guardando ? 'Guardando…' : 'Guardar'}
              </button>
              <button onClick={() => setEditando(null)} className="flex-1 rounded-lg border px-4 py-2 text-gray-700 hover:bg-gray-50">Cancelar</button>
            </div>
          </Dialogo>
        </div>
      )}

      {quitar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Dialogo onClose={() => setQuitar(null)} etiqueta={quitar.modo === 'eliminar' ? 'Eliminar rol' : 'Desactivar rol'} className="w-full max-w-md rounded-xl bg-white p-6">
            <h3 className="mb-2 text-lg font-semibold">{quitar.modo === 'eliminar' ? `¿Eliminar el rol ${quitar.rol.nombre}?` : `¿Desactivar el rol ${quitar.rol.nombre}?`}</h3>
            {(quitar.rol.usuarios || 0) > 0 ? (
              <>
                <p className="mb-3 text-sm text-gray-600">
                  Tiene {quitar.rol.usuarios} {quitar.rol.usuarios === 1 ? 'usuario' : 'usuarios'}. Nadie puede quedar sin rol: elegí a qué rol pasan.
                </p>
                <select value={moverA} onChange={(e) => setMoverA(e.target.value ? Number(e.target.value) : '')} className="mb-4 w-full rounded-lg border px-3 py-2" aria-label="Rol al que pasan los usuarios">
                  <option value="">Elegí un rol…</option>
                  {lista.filter((r) => r.activo && r.id !== quitar.rol.id && (r.id !== OWNER_ID || esOwner(yo)) && puedoTocar(r)).map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
                </select>
              </>
            ) : (
              <p className="mb-4 text-sm text-gray-600">No tiene usuarios. {quitar.modo === 'eliminar' ? 'Los roles que dependían de él pasan a depender de su jefe.' : 'Se puede volver a activar cuando quieras.'}</p>
            )}
            <div className="flex gap-3">
              <button onClick={confirmarQuitar} className={`flex-1 rounded-lg px-4 py-2 font-medium text-white ${quitar.modo === 'eliminar' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>
                {quitar.modo === 'eliminar' ? 'Eliminar' : 'Desactivar'}
              </button>
              <button onClick={() => setQuitar(null)} className="flex-1 rounded-lg border px-4 py-2 text-gray-700 hover:bg-gray-50">Cancelar</button>
            </div>
          </Dialogo>
        </div>
      )}
    </div>
  );
}
