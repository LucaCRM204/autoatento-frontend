/**
 * Configuración de la agenda: servicios, equipo (horarios, servicios, Google Calendar), ausencias y
 * cierres, reglas, feriados y cobro de señas (Mercado Pago del negocio, por OAuth: nunca se piden claves).
 */
import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { agenda, type AjustesFeriados, type Bloqueo, type Profesional, type Reglas, type Resumen, type Servicio } from './api';
import { COLOR_DEFECTO, cuando, fechaCorta, fechaLarga, plata } from './formato';
import { Boton, Campo, Cargando, Interruptor, Modal, Pestanias, Tarjeta, Vacio } from './ui';
import Horarios from './Horarios';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';

type Pestania = 'servicios' | 'equipo' | 'ausencias' | 'reglas' | 'feriados' | 'cobros';

export default function Configuracion({ res, onCambio, inicial = 'servicios' }: { res: Resumen; onCambio: () => void; inicial?: Pestania }) {
  const [p, setP] = useState<Pestania>(inicial);
  if (!res.gestor) return <Vacio titulo="Solo el dueño o un encargado" texto="La configuración de la agenda la cambian el dueño, un admin o un encargado." />;
  return (
    <div className="space-y-4">
      <Pestanias valor={p} onChange={setP} opciones={[
        { v: 'servicios', t: 'Servicios' }, { v: 'equipo', t: 'Equipo y horarios' }, { v: 'ausencias', t: 'Vacaciones y cierres' },
        { v: 'reglas', t: 'Reglas' }, { v: 'feriados', t: 'Feriados' }, { v: 'cobros', t: 'Señas y calendario' },
      ]} />
      {p === 'servicios' && <Servicios res={res} onCambio={onCambio} />}
      {p === 'equipo' && <Equipo res={res} onCambio={onCambio} />}
      {p === 'ausencias' && <Ausencias res={res} />}
      {p === 'reglas' && <ReglasForm res={res} onCambio={onCambio} />}
      {p === 'feriados' && <Feriados res={res} onCambio={onCambio} />}
      {p === 'cobros' && <Cobros res={res} onCambio={onCambio} />}
    </div>
  );
}

// ---------- servicios ----------
function Servicios({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const [editando, setEditando] = useState<Servicio | 'nuevo' | null>(null);
  return (
    <Tarjeta titulo="Servicios" accion={<Boton chico onClick={() => setEditando('nuevo')}><Plus size={16} /> Nuevo servicio</Boton>}>
      {!res.servicios.length ? <Vacio titulo="Sin servicios" texto="Cargá lo que ofrecés, con duración y precio: el bot los usa para dar turnos y contestar precios." /> : (
        <ul className="divide-y divide-atx-borde">
          {res.servicios.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setEditando(s)} className={`flex w-full flex-wrap items-center justify-between gap-2 px-1 py-2.5 text-left hover:bg-atx-panel2 ${s.activo ? '' : 'opacity-50'}`}>
                <span>
                  <span className="block font-semibold">{s.nombre}{!s.activo ? ' (no se ofrece)' : ''}</span>
                  <span className="block text-xs text-atx-suave">
                    {s.duracion_min} min{s.buffer_min ? ` + ${s.buffer_min} entre turnos` : ''} · {s.profesionales.length} profesional{s.profesionales.length === 1 ? '' : 'es'}
                    {s.sena_monto ? ` · seña ${plata(s.sena_monto)}` : ''}{s.volver_dias ? ` · "volvé" a los ${s.volver_dias} días` : ''}
                  </span>
                </span>
                <span className="atx-mono font-semibold">{s.precio ? plata(s.precio) : 'a consultar'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editando && <ServicioForm res={res} s={editando === 'nuevo' ? null : editando} onClose={() => setEditando(null)} onListo={() => { setEditando(null); onCambio(); }} />}
    </Tarjeta>
  );
}

function ServicioForm({ res, s, onClose, onListo }: { res: Resumen; s: Servicio | null; onClose: () => void; onListo: () => void }) {
  const [d, setD] = useState({
    nombre: s?.nombre || '', descripcion: s?.descripcion || '', duracion_min: s?.duracion_min ?? 30, buffer_min: s?.buffer_min ?? 0,
    precio: s?.precio ?? '', sena_monto: s?.sena_monto ?? '', volver_dias: s?.volver_dias ?? '', indicaciones: s?.indicaciones || '', activo: s?.activo ?? true,
    profesionales: s?.profesionales ?? res.profesionales.filter((p) => p.activo).map((p) => p.id),
  });
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    setGuardando(true);
    try {
      await agenda.guardarServicio({
        nombre: d.nombre, descripcion: d.descripcion || null, duracion_min: Number(d.duracion_min), buffer_min: Number(d.buffer_min) || 0,
        precio: d.precio === '' ? null : Number(d.precio), sena_monto: d.sena_monto === '' ? null : Number(d.sena_monto),
        volver_dias: d.volver_dias === '' ? null : Number(d.volver_dias), indicaciones: d.indicaciones || null, activo: d.activo, profesionales: d.profesionales,
      }, s?.id);
      avisar('Servicio guardado', 'ok');
      onListo();
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setGuardando(false); }
  };
  const n = (k: 'duracion_min' | 'buffer_min' | 'precio' | 'sena_monto' | 'volver_dias') => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value === '' ? '' : Number(e.target.value) });
  return (
    <Modal titulo={s ? 'Editar servicio' : 'Nuevo servicio'} onClose={onClose} ancho="max-w-xl"
      pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={guardando || !d.nombre.trim()}>Guardar</Boton></>}>
      <div className="space-y-3">
        <Campo etiqueta="Nombre" htmlFor="sv-n"><input id="sv-n" className="atx-campo" maxLength={120} value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} /></Campo>
        <div className="grid gap-3 sm:grid-cols-3">
          <Campo etiqueta="Duración (min)" htmlFor="sv-d"><input id="sv-d" type="number" min={5} max={720} step={5} className="atx-campo" value={d.duracion_min} onChange={n('duracion_min')} /></Campo>
          <Campo etiqueta="Entre turnos (min)" htmlFor="sv-b" ayuda="Limpieza, preparación."><input id="sv-b" type="number" min={0} max={240} step={5} className="atx-campo" value={d.buffer_min} onChange={n('buffer_min')} /></Campo>
          <Campo etiqueta="Precio ($)" htmlFor="sv-p" ayuda="Vacío = a consultar."><input id="sv-p" type="number" min={0} className="atx-campo" value={d.precio} onChange={n('precio')} /></Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Seña ($)" htmlFor="sv-s" ayuda={res.integraciones.mercadopago.conectado ? 'Vacío = no pide seña.' : 'Para cobrarla, conectá Mercado Pago en "Señas y calendario".'}>
            <input id="sv-s" type="number" min={0} className="atx-campo" value={d.sena_monto} onChange={n('sena_monto')} />
          </Campo>
          <Campo etiqueta='"Volvé" a los (días)' htmlFor="sv-v" ayuda="Le escribe al cliente para que vuelva. Vacío = no.">
            <input id="sv-v" type="number" min={1} max={730} className="atx-campo" value={d.volver_dias} onChange={n('volver_dias')} />
          </Campo>
        </div>
        <Campo etiqueta="Indicaciones previas (opcional)" htmlFor="sv-i" ayuda='Ej.: "Venir en ayunas de 8 horas". Se las manda al confirmar y en el recordatorio.'>
          <textarea id="sv-i" rows={2} className="atx-campo" maxLength={500} value={d.indicaciones} onChange={(e) => setD({ ...d, indicaciones: e.target.value })} />
        </Campo>
        <Campo etiqueta="Descripción para el bot (opcional)" htmlFor="sv-desc"><input id="sv-desc" className="atx-campo" maxLength={300} value={d.descripcion} onChange={(e) => setD({ ...d, descripcion: e.target.value })} /></Campo>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-atx-suave">Quiénes lo hacen</legend>
          <div className="flex flex-wrap gap-2">
            {res.profesionales.filter((p) => p.activo).map((p) => (
              <label key={p.id} className="flex items-center gap-1.5 rounded-lg border border-atx-borde px-2 py-1 text-sm">
                <input type="checkbox" checked={d.profesionales.includes(p.id)} onChange={(e) => setD({ ...d, profesionales: e.target.checked ? [...d.profesionales, p.id] : d.profesionales.filter((x) => x !== p.id) })} />
                {p.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        <Interruptor activo={d.activo} onChange={(v) => setD({ ...d, activo: v })} etiqueta="Se ofrece" ayuda="Apagado, el bot no lo ofrece (los turnos que ya hay quedan)." />
      </div>
    </Modal>
  );
}

// ---------- equipo ----------
function Equipo({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const [editando, setEditando] = useState<Profesional | 'nuevo' | null>(null);
  const activos = res.profesionales.filter((p) => p.activo).length;
  const lleno = res.max_profesionales !== null && activos >= res.max_profesionales;
  const google = (id: number) => res.integraciones.google.profesionales.find((g) => g.profesional_id === id);
  return (
    <Tarjeta titulo="Equipo y horarios" accion={<Boton chico disabled={lleno} onClick={() => setEditando('nuevo')}><Plus size={16} /> Sumar profesional</Boton>}>
      {res.max_profesionales !== null && <p className="mb-3 text-sm text-atx-suave">Tu plan incluye hasta {res.max_profesionales} profesional{res.max_profesionales === 1 ? '' : 'es'} ({activos} en uso).{lleno ? ' Para sumar más, pedí el cambio de plan en Mi cuenta.' : ''}</p>}
      {!res.profesionales.length ? <Vacio titulo="Sin profesionales" texto="Sumá a quienes atienden, con sus días y horarios." /> : (
        <ul className="divide-y divide-atx-borde">
          {res.profesionales.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setEditando(p)} className={`flex w-full flex-wrap items-center justify-between gap-2 px-1 py-2.5 text-left hover:bg-atx-panel2 ${p.activo ? '' : 'opacity-50'}`}>
                <span className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: p.color || COLOR_DEFECTO }} />
                  <span>
                    <span className="block font-semibold">{p.nombre}{!p.activo ? ' (inactivo)' : ''}</span>
                    <span className="block text-xs text-atx-suave">{resumenHorario(p)}</span>
                  </span>
                </span>
                <span className="text-xs text-atx-suave">{p.servicios.length} servicios{google(p.id) ? ' · Google Calendar' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {editando && <ProfesionalForm res={res} p={editando === 'nuevo' ? null : editando} onClose={() => setEditando(null)} onListo={() => { setEditando(null); onCambio(); }} />}
    </Tarjeta>
  );
}

function resumenHorario(p: Profesional) {
  if (!p.horarios.length) return 'Sin horario cargado';
  const dias = [...new Set(p.horarios.map((h) => h.dia))];
  const nombres = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const desde = p.horarios.map((h) => h.desde).sort()[0];
  const hasta = p.horarios.map((h) => h.hasta).sort().slice(-1)[0];
  return `${[1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map((d) => nombres[d]).join(' ')} · ${desde} a ${hasta}`;
}

function ProfesionalForm({ res, p, onClose, onListo }: { res: Resumen; p: Profesional | null; onClose: () => void; onListo: () => void }) {
  const [nombre, setNombre] = useState(p?.nombre || '');
  const [color, setColor] = useState(p?.color || COLOR_DEFECTO);
  const [activo, setActivo] = useState(p?.activo ?? true);
  const [horarios, setHorarios] = useState(p?.horarios ?? [1, 2, 3, 4, 5].map((dia) => ({ dia, desde: '09:00', hasta: '18:00' })));
  const [servicios, setServicios] = useState<number[]>(p?.servicios ?? res.servicios.filter((s) => s.activo).map((s) => s.id));
  const [guardando, setGuardando] = useState(false);
  const g = p ? res.integraciones.google.profesionales.find((x) => x.profesional_id === p.id) : null;
  const guardar = async () => {
    setGuardando(true);
    try { await agenda.guardarProfesional({ nombre, color, activo, horarios, servicios }, p?.id); avisar('Guardado', 'ok'); onListo(); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setGuardando(false); }
  };
  const conectarGoogle = async () => {
    if (!p) return;
    try { const r = await agenda.conectarGoogle(p.id); window.location.href = r.url; } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  const desconectarGoogle = async () => {
    if (!p || !(await confirmar({ titulo: '¿Desconectar Google Calendar?', texto: 'Los turnos dejan de copiarse a su calendario y sus eventos dejan de bloquear la agenda.', peligro: true }))) return;
    try { await agenda.desconectarGoogle(p.id); avisar('Desconectado', 'ok'); onListo(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  return (
    <Modal titulo={p ? `Editar: ${p.nombre}` : 'Sumar profesional'} onClose={onClose} ancho="max-w-2xl"
      pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={guardando || !nombre.trim()}>Guardar</Boton></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr,auto]">
          <Campo etiqueta="Nombre" htmlFor="pf-n"><input id="pf-n" className="atx-campo" maxLength={100} value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
          <Campo etiqueta="Color" htmlFor="pf-c"><input id="pf-c" type="color" className="h-[42px] w-16 cursor-pointer rounded-lg border border-atx-borde bg-transparent" value={color} onChange={(e) => setColor(e.target.value)} /></Campo>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-atx-suave">Días y horarios de atención</p>
          <Horarios valor={horarios} onChange={setHorarios} />
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-atx-suave">Servicios que hace</legend>
          <div className="flex flex-wrap gap-2">
            {res.servicios.filter((s) => s.activo).map((s) => (
              <label key={s.id} className="flex items-center gap-1.5 rounded-lg border border-atx-borde px-2 py-1 text-sm">
                <input type="checkbox" checked={servicios.includes(s.id)} onChange={(e) => setServicios(e.target.checked ? [...servicios, s.id] : servicios.filter((x) => x !== s.id))} />
                {s.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        {p && <Interruptor activo={activo} onChange={setActivo} etiqueta="Activo" ayuda="Inactivo: no aparece en la agenda ni el bot le da turnos." />}
        {p && (
          <div className="rounded-xl border border-atx-borde p-3">
            <p className="font-medium">Google Calendar (opcional)</p>
            {!res.integraciones.google.disponible ? <p className="text-sm text-atx-suave">Todavía no está habilitado: lo activa el administrador de Alluma CRM.</p>
              : g ? (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>Conectado{g.cuenta ? ` a ${g.cuenta}` : ''}{g.estado === 'error' ? ` · con error: ${g.error || 'volvé a conectarlo'}` : ''}</span>
                  <Boton variante="peligro" chico onClick={desconectarGoogle}>Desconectar</Boton>
                </div>
              ) : (
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-atx-suave">Copia sus turnos a su calendario y lo que tenga ahí ocupado no se ofrece.</span>
                  <Boton variante="secundario" chico onClick={conectarGoogle}>Conectar</Boton>
                </div>
              )}
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------- ausencias / cierres ----------
function Ausencias({ res }: { res: Resumen }) {
  const [lista, setLista] = useState<Bloqueo[] | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const cargar = useCallback(async () => { try { setLista((await agenda.bloqueos()).bloqueos); } catch (e) { avisar(mensajeDeError(e), 'error'); } }, []);
  useEffect(() => { cargar(); }, [cargar]);
  const nombre = (id: number | null) => (id ? res.profesionales.find((p) => p.id === id)?.nombre || 'Profesional' : 'Todo el negocio');
  const fmt = (b: Bloqueo) => (b.desde.endsWith('00:00:00') && b.hasta.endsWith('00:00:00')
    ? `${fechaCorta(b.desde.slice(0, 10))} al ${fechaCorta(new Date(Date.parse(`${b.hasta.slice(0, 10)}T00:00:00Z`) - 86400000).toISOString().slice(0, 10))}`
    : `${cuando(b.desde)} a ${b.hasta.slice(0, 10) === b.desde.slice(0, 10) ? b.hasta.slice(11, 16) : cuando(b.hasta)}`);
  return (
    <Tarjeta titulo="Vacaciones, ausencias y cierres" accion={<Boton chico onClick={() => setNuevo(true)}><Plus size={16} /> Agregar</Boton>}>
      <p className="mb-3 text-sm text-atx-suave">En esos días u horarios el bot no da turnos. Los turnos que ya estaban no se cancelan solos: revisalos en la agenda.</p>
      {!lista ? <Cargando /> : !lista.length ? <Vacio titulo="Nada cargado" texto="Cargá vacaciones, un trámite, un día que cierran." /> : (
        <ul className="divide-y divide-atx-borde">
          {lista.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <span className="block font-semibold">{b.tipo === 'vacaciones' ? 'Vacaciones' : b.tipo === 'cierre' ? 'Cierre' : 'Ausencia'} · {nombre(b.profesional_id)}</span>
                <span className="atx-mono block text-xs text-atx-suave">{fmt(b)}{b.motivo ? ` · ${b.motivo}` : ''}</span>
              </span>
              <Boton variante="fantasma" chico aria-label="Borrar" onClick={async () => { try { await agenda.borrarBloqueo(b.id); cargar(); } catch (e) { avisar(mensajeDeError(e), 'error'); } }}><Trash2 size={16} /></Boton>
            </li>
          ))}
        </ul>
      )}
      {nuevo && <NuevoBloqueo res={res} onClose={() => setNuevo(false)} onListo={() => { setNuevo(false); cargar(); }} />}
    </Tarjeta>
  );
}

function NuevoBloqueo({ res, onClose, onListo }: { res: Resumen; onClose: () => void; onListo: () => void }) {
  const [tipo, setTipo] = useState<Bloqueo['tipo']>('vacaciones');
  const [prof, setProf] = useState<number | ''>(res.profesionales.find((p) => p.activo)?.id ?? '');
  const [diaCompleto, setDiaCompleto] = useState(true);
  const [desde, setDesde] = useState(res.hoy);
  const [hasta, setHasta] = useState(res.hoy);
  const [hDesde, setHDesde] = useState('13:00');
  const [hHasta, setHHasta] = useState('15:00');
  const [motivo, setMotivo] = useState('');
  const guardar = async () => {
    try {
      await agenda.crearBloqueo({
        tipo, profesional_id: tipo === 'cierre' ? null : (prof || null), motivo: motivo || null,
        desde: diaCompleto ? desde : `${desde} ${hDesde}`, hasta: diaCompleto ? hasta : `${desde} ${hHasta}`,
      });
      avisar('Guardado', 'ok');
      onListo();
    } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  return (
    <Modal titulo="Vacaciones, ausencia o cierre" onClose={onClose} pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar}>Guardar</Boton></>}>
      <div className="space-y-3">
        <Campo etiqueta="Qué es" htmlFor="bq-t">
          <select id="bq-t" className="atx-campo" value={tipo} onChange={(e) => setTipo(e.target.value as Bloqueo['tipo'])}>
            <option value="vacaciones">Vacaciones de un profesional</option>
            <option value="bloqueo">Ausencia o bloqueo de horario</option>
            <option value="cierre">Cierra todo el negocio</option>
          </select>
        </Campo>
        {tipo !== 'cierre' && (
          <Campo etiqueta="Profesional" htmlFor="bq-p">
            <select id="bq-p" className="atx-campo" value={prof} onChange={(e) => setProf(e.target.value ? Number(e.target.value) : '')}>
              {res.profesionales.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={diaCompleto} onChange={(e) => setDiaCompleto(e.target.checked)} /> Días completos</label>
        {diaCompleto ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Campo etiqueta="Desde el" htmlFor="bq-d"><input id="bq-d" type="date" className="atx-campo" value={desde} onChange={(e) => { setDesde(e.target.value); if (e.target.value > hasta) setHasta(e.target.value); }} /></Campo>
            <Campo etiqueta="Hasta el (inclusive)" htmlFor="bq-h"><input id="bq-h" type="date" className="atx-campo" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} /></Campo>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <Campo etiqueta="Día" htmlFor="bq-dd"><input id="bq-dd" type="date" className="atx-campo" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
            <Campo etiqueta="De" htmlFor="bq-hd"><input id="bq-hd" type="time" className="atx-campo" value={hDesde} onChange={(e) => setHDesde(e.target.value)} /></Campo>
            <Campo etiqueta="A" htmlFor="bq-hh"><input id="bq-hh" type="time" className="atx-campo" value={hHasta} onChange={(e) => setHHasta(e.target.value)} /></Campo>
          </div>
        )}
        <Campo etiqueta="Motivo (opcional, no lo ve el cliente)" htmlFor="bq-m"><input id="bq-m" className="atx-campo" maxLength={150} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
      </div>
    </Modal>
  );
}

// ---------- reglas ----------
function ReglasForm({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const [r, setR] = useState<Reglas>(res.ajustes.reglas);
  const [guardando, setGuardando] = useState(false);
  // Los números se validan acá con el nombre que ve el usuario (no "paso_min: …")
  const rangos: Array<[keyof Reglas, string, number, number]> = [];
  const num = (k: keyof Reglas, etiqueta: string, ayuda: string, min: number, max: number) => {
    rangos.push([k, etiqueta, min, max]);
    return (
      <Campo etiqueta={etiqueta} htmlFor={`rg-${k}`} ayuda={ayuda}>
        <input id={`rg-${k}`} type="number" min={min} max={max} className="atx-campo" value={(r[k] as unknown) === '' ? '' : Number(r[k])}
          onChange={(e) => setR({ ...r, [k]: e.target.value === '' ? '' : Number(e.target.value) } as Reglas)} />
      </Campo>
    );
  };
  const guardar = async () => {
    for (const [k, etiqueta, min, max] of rangos) {
      const v = r[k] as unknown;
      if (v === '' || !Number.isFinite(Number(v)) || Number(v) < min || Number(v) > max) return avisar(`${etiqueta}: poné un número entre ${min} y ${max}`, 'error');
    }
    setGuardando(true);
    try { await agenda.ajustes('reglas', r); avisar('Reglas guardadas', 'ok'); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setGuardando(false); }
  };
  return (
    <Tarjeta titulo="Reglas de la agenda" accion={<Boton chico onClick={guardar} disabled={guardando}>Guardar</Boton>}>
      <div className="grid gap-4 md:grid-cols-2">
        {num('anticipacion_min_horas', 'Anticipación mínima (horas)', 'El bot no da turnos con menos de esto.', 0, 720)}
        {num('anticipacion_max_dias', 'Anticipación máxima (días)', 'Hasta cuántos días para adelante se reserva.', 1, 365)}
        {num('cancelar_hasta_horas', 'Cancelar o reprogramar hasta (horas antes)', 'Después, el bot no cancela: pasa la charla a una persona.', 0, 720)}
        {num('paso_min', 'Cada cuántos minutos se ofrecen horarios', 'Ej.: 15 → 10:00, 10:15, 10:30…', 5, 120)}
        {num('sena_minutos', 'Tiempo para pagar la seña (minutos)', 'Si no paga, el turno se libera solo.', 5, 1440)}
        {num('espera_minutos', 'Tiempo para aceptar un lugar de la lista de espera (min)', 'Si no responde, se le ofrece al siguiente.', 5, 1440)}
        {num('reanudar_bot_horas', 'El bot vuelve a una charla después de (horas)', 'Cuando alguien del equipo contestó. 0 = no vuelve solo.', 0, 720)}
        <div className="space-y-1">
          <Interruptor activo={r.sobreturnos} onChange={(v) => setR({ ...r, sobreturnos: v })} etiqueta="Permitir sobreturnos" ayuda="Solo cargados a mano por el equipo. El bot nunca da sobreturnos." />
          <Interruptor activo={r.recordatorio_24} onChange={(v) => setR({ ...r, recordatorio_24: v })} etiqueta="Recordatorio 24 h antes" ayuda="Con respuesta: 1 confirmo, 2 reprogramo, 3 cancelo." />
          <Interruptor activo={r.recordatorio_2} onChange={(v) => setR({ ...r, recordatorio_2: v })} etiqueta="Recordatorio 2 h antes" />
        </div>
      </div>
    </Tarjeta>
  );
}

// ---------- feriados ----------
function Feriados({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const anioActual = Number(res.hoy.slice(0, 4));
  const [anio, setAnio] = useState(anioActual);
  const [lista, setLista] = useState<Array<{ fecha: string; nombre: string }> | null>(null);
  const [aj, setAj] = useState<AjustesFeriados>(res.ajustes.feriados);
  const [extra, setExtra] = useState('');
  useEffect(() => { setLista(null); agenda.feriados(anio).then((r) => setLista(r.feriados)).catch(() => setLista([])); }, [anio]);
  const guardar = async (nuevo: AjustesFeriados) => {
    setAj(nuevo);
    try { await agenda.ajustes('feriados', nuevo); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); setAj(aj); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Feriados nacionales" accion={<Pestanias valor={String(anio)} onChange={(v) => setAnio(Number(v))} opciones={[{ v: String(anioActual), t: String(anioActual) }, { v: String(anioActual + 1), t: String(anioActual + 1) }]} />}>
        <Interruptor activo={aj.abre_feriados} onChange={(v) => guardar({ ...aj, abre_feriados: v })} etiqueta="Abrimos los feriados" ayuda="Si está apagado, el bot no da turnos en feriados (salvo los que marques abajo)." />
        {!lista ? <Cargando /> : (
          <ul className="mt-2 divide-y divide-atx-borde">
            {lista.map((f) => {
              const pasado = f.fecha < res.hoy;
              const abre = aj.abre_feriados || aj.abiertos.includes(f.fecha);
              return (
                <li key={f.fecha} className={`flex items-center justify-between gap-2 py-1.5 text-sm ${pasado ? 'opacity-50' : ''}`}>
                  <span><span className="atx-mono">{fechaCorta(f.fecha)}</span> · {f.nombre}</span>
                  {!aj.abre_feriados && !pasado && (
                    <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={abre}
                      onChange={(e) => guardar({ ...aj, abiertos: e.target.checked ? [...aj.abiertos, f.fecha] : aj.abiertos.filter((x) => x !== f.fecha) })} /> Abrimos</label>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-xs text-atx-suave">Calculados con los traslados de la ley 27.399. Los "días no laborables" con fines turísticos no están: si cerrás, agregalos a la derecha.</p>
      </Tarjeta>
      <Tarjeta titulo="Otros días que cerramos">
        <p className="mb-2 text-sm text-atx-suave">Feriados provinciales, días no laborables, puentes, inventario…</p>
        <div className="flex gap-2">
          <input type="date" className="atx-campo" value={extra} min={res.hoy} onChange={(e) => setExtra(e.target.value)} aria-label="Día que cierra" />
          <Boton onClick={() => { if (extra && !aj.cerrados.includes(extra)) guardar({ ...aj, cerrados: [...aj.cerrados, extra] }); setExtra(''); }} disabled={!extra}>Agregar</Boton>
        </div>
        <ul className="mt-3 divide-y divide-atx-borde">
          {aj.cerrados.map((f) => (
            <li key={f} className="flex items-center justify-between py-1.5 text-sm">
              <span>{fechaLarga(f)}</span>
              <Boton variante="fantasma" chico aria-label="Quitar" onClick={() => guardar({ ...aj, cerrados: aj.cerrados.filter((x) => x !== f) })}><Trash2 size={14} /></Boton>
            </li>
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}

// ---------- señas (Mercado Pago) y calendario ----------
function Cobros({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const mp = res.integraciones.mercadopago;
  const conectar = async () => {
    try { const r = await agenda.conectarMP(); window.location.href = r.url; } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  const desconectar = async () => {
    if (!(await confirmar({ titulo: '¿Desconectar Mercado Pago?', texto: 'Los servicios con seña se van a reservar sin pedirla hasta que lo vuelvas a conectar.', peligro: true }))) return;
    try { await agenda.desconectarMP(); avisar('Mercado Pago desconectado', 'ok'); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Señas con Mercado Pago">
        <p className="mb-3 text-sm text-atx-suave">Para los servicios que piden seña, el bot manda un link de pago y el turno queda guardado {res.ajustes.reglas.sena_minutos} minutos. La plata va directo a la cuenta de Mercado Pago del negocio. Se conecta con tu usuario de Mercado Pago: nunca te pedimos claves.</p>
        {!mp.disponible ? <p className="rounded-xl border border-atx-borde bg-atx-panel2 px-3 py-2 text-sm">La conexión con Mercado Pago todavía no está habilitada. Mientras tanto, los servicios con seña se reservan sin pedirla.</p>
          : mp.conectado ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">Conectado{mp.cuenta ? `: ${mp.cuenta}` : ''}{mp.estado === 'error' ? ` · con error (${mp.error || 'volvé a conectar'})` : ''}</span>
              <Boton variante="peligro" chico onClick={desconectar}>Desconectar</Boton>
            </div>
          ) : <Boton onClick={conectar}>Conectar Mercado Pago</Boton>}
        <p className="mt-3 text-xs text-atx-suave">Servicios con seña: {res.servicios.filter((s) => s.sena_monto && s.activo).map((s) => `${s.nombre} (${plata(s.sena_monto)})`).join(', ') || 'ninguno (se configura en cada servicio)'}.</p>
      </Tarjeta>
      <Tarjeta titulo="Google Calendar">
        <p className="text-sm text-atx-suave">Cada profesional puede conectar su Google Calendar desde Equipo y horarios: sus turnos se copian ahí, y lo que tenga ocupado en su calendario no se ofrece.</p>
        {!res.integraciones.google.disponible && <p className="mt-2 text-sm">Todavía no está habilitado: lo activa el administrador de Alluma CRM.</p>}
      </Tarjeta>
    </div>
  );
}
