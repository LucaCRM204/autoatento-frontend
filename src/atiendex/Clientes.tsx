/** Clientes (ficha con historial, "no escribir más", borrar por Ley 25.326) y lista de espera. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Trash2, UserPlus } from 'lucide-react';
import { agenda, type Cliente, type Espera, type FichaCliente, type Resumen } from './api';
import { ESTADOS, cuando, fechaCorta, plata, telLindo } from './formato';
import { Boton, Campo, Cargando, Interruptor, Modal, Pestanias, Tarjeta, Vacio } from './ui';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';
import { NuevoTurno } from './TurnoDialogos';

export default function Clientes({ res, onAbrirCharla }: { res: Resumen; onAbrirCharla?: (tel: string) => void }) {
  const [pestania, setPestania] = useState<'clientes' | 'espera'>('clientes');
  return (
    <div className="space-y-4">
      <Pestanias valor={pestania} onChange={setPestania} opciones={[{ v: 'clientes', t: 'Clientes' }, { v: 'espera', t: 'Lista de espera' }]} />
      {pestania === 'clientes' ? <ListaClientes res={res} onAbrirCharla={onAbrirCharla} /> : <ListaEspera res={res} />}
    </div>
  );
}

function ListaClientes({ res, onAbrirCharla }: { res: Resumen; onAbrirCharla?: (tel: string) => void }) {
  const [q, setQ] = useState('');
  const [datos, setDatos] = useState<{ clientes: Cliente[]; total: number } | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [offset, setOffset] = useState(0);
  const cargar = useCallback(async () => {
    try { setDatos(await agenda.clientes(q.trim(), offset)); } catch (e) { avisar(mensajeDeError(e, 'No se pudieron cargar los clientes'), 'error'); }
  }, [q, offset]);
  useEffect(() => { const t = window.setTimeout(cargar, 250); return () => window.clearTimeout(t); }, [cargar]);

  return (
    <Tarjeta titulo={`Clientes${datos ? ` (${datos.total})` : ''}`} accion={<Boton chico onClick={() => setNuevo(true)}><UserPlus size={16} /> Nuevo cliente</Boton>}>
      <div className="relative mb-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-atx-suave" aria-hidden="true" />
        <input className="atx-campo !pl-9" placeholder="Buscar por nombre, teléfono o email" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0); }} aria-label="Buscar clientes" />
      </div>
      {!datos ? <Cargando /> : !datos.clientes.length ? (
        <Vacio titulo={q ? 'No hay clientes con esa búsqueda' : 'Todavía no hay clientes'} texto="Los clientes se crean solos cuando sacan un turno por WhatsApp o cuando cargás uno a mano." />
      ) : (
        <>
          <ul className="divide-y divide-atx-borde">
            {datos.clientes.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setAbierto(c.id)} className="flex w-full flex-wrap items-center justify-between gap-2 px-1 py-2.5 text-left hover:bg-atx-panel2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{c.nombre || 'Sin nombre'}{c.es_prueba ? ' · prueba' : ''}</span>
                    <span className="atx-mono block text-xs text-atx-suave">{telLindo(c.telefono)}</span>
                  </span>
                  <span className="text-right text-xs text-atx-suave">
                    {c.proximo_turno ? <span className="block text-atx-texto">Próximo: {cuando(c.proximo_turno)}</span> : c.ultimo_turno ? <span className="block">Último: {fechaCorta(c.ultimo_turno.slice(0, 10))}</span> : null}
                    <span className="block">{c.turnos ?? 0} turnos{c.no_volver ? ' · no escribir' : ''}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {datos.total > 50 && (
            <div className="mt-3 flex items-center justify-between text-sm">
              <Boton variante="secundario" chico disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>Anteriores</Boton>
              <span className="text-atx-suave">{offset + 1}–{Math.min(offset + 50, datos.total)} de {datos.total}</span>
              <Boton variante="secundario" chico disabled={offset + 50 >= datos.total} onClick={() => setOffset(offset + 50)}>Siguientes</Boton>
            </div>
          )}
        </>
      )}
      {abierto && <FichaClienteModal id={abierto} res={res} gestor={res.gestor} onClose={() => setAbierto(null)} onCambio={cargar} onAbrirCharla={onAbrirCharla} />}
      {nuevo && <NuevoCliente onClose={() => setNuevo(false)} onListo={(id) => { setNuevo(false); cargar(); setAbierto(id); }} />}
    </Tarjeta>
  );
}

function NuevoCliente({ onClose, onListo }: { onClose: () => void; onListo: (id: number) => void }) {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const guardar = async () => {
    setEnviando(true);
    try { const r = await agenda.crearCliente({ nombre: nombre.trim(), telefono: telefono.trim(), email: email.trim() || undefined }); avisar('Cliente guardado', 'ok'); onListo(r.cliente.id); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setEnviando(false); }
  };
  return (
    <Modal titulo="Nuevo cliente" onClose={onClose} pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={enviando || !nombre.trim()}>Guardar</Boton></>}>
      <div className="space-y-3">
        <Campo etiqueta="Nombre y apellido" htmlFor="nc-nombre"><input id="nc-nombre" className="atx-campo" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
        <Campo etiqueta="WhatsApp" htmlFor="nc-tel" ayuda="Con código de área, sin 0 ni 15. Ej.: 11 5555 1234"><input id="nc-tel" className="atx-campo" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></Campo>
        <Campo etiqueta="Email (opcional)" htmlFor="nc-email"><input id="nc-email" type="email" className="atx-campo" value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
      </div>
    </Modal>
  );
}

function FichaClienteModal({ id, res, gestor, onClose, onCambio, onAbrirCharla }: { id: number; res: Resumen; gestor: boolean; onClose: () => void; onCambio: () => void; onAbrirCharla?: (tel: string) => void }) {
  const [c, setC] = useState<FichaCliente | null>(null);
  const [notas, setNotas] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [turnoNuevo, setTurnoNuevo] = useState(false);
  // onClose llega como función nueva en cada render del padre: con un ref, recargar la lista no
  // vuelve a pedir la ficha (y no pisa lo que se está escribiendo).
  const cerrarRef = useRef(onClose);
  useEffect(() => { cerrarRef.current = onClose; }, [onClose]);
  const cargar = useCallback(async () => {
    try {
      const r = await agenda.cliente(id);
      setC(r.cliente); setNotas(r.cliente.notas || ''); setNombre(r.cliente.nombre || ''); setTelefono(r.cliente.telefono || '');
    } catch (e) { avisar(mensajeDeError(e), 'error'); cerrarRef.current(); }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  const guardar = async (cambios: Partial<Cliente>, ok = 'Guardado') => {
    try { const r = await agenda.guardarCliente(id, cambios); setC(r.cliente); avisar(ok, 'ok'); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  const borrar = async () => {
    if (!c) return;
    const ok = await confirmar({ titulo: `¿Borrar a ${c.nombre || 'este cliente'}?`, texto: 'Se borran sus datos, todos sus turnos (también los pasados) y su lugar en la lista de espera. Es lo que corresponde si pide que borren sus datos (Ley 25.326). No se puede deshacer.', confirmarTexto: 'Borrar definitivamente', peligro: true });
    if (!ok) return;
    try { await agenda.borrarCliente(id); avisar('Cliente borrado', 'ok'); onCambio(); onClose(); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  return (
    <Modal titulo={c?.nombre || 'Cliente'} onClose={onClose} ancho="max-w-xl"
      pie={c && <>
        {gestor && <Boton variante="peligro" onClick={borrar}><Trash2 size={16} /> Borrar datos</Boton>}
        {c.telefono && onAbrirCharla && <Boton variante="secundario" onClick={() => onAbrirCharla(c.telefono!)}>Ver charla</Boton>}
        <Boton onClick={() => setTurnoNuevo(true)}>Darle un turno</Boton>
      </>}>
      {!c ? <Cargando /> : (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <Campo etiqueta="Nombre" htmlFor="fc-nombre"><input id="fc-nombre" className="atx-campo" value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={() => nombre.trim() && nombre !== c.nombre && guardar({ nombre: nombre.trim() })} /></Campo>
            <Campo etiqueta="WhatsApp" htmlFor="fc-tel"><input id="fc-tel" className="atx-campo" value={telefono} onChange={(e) => setTelefono(e.target.value)} onBlur={() => telefono !== (c.telefono || '') && guardar({ telefono: telefono.trim() || null })} /></Campo>
          </div>
          <Campo etiqueta="Notas (solo datos del turno: nada de historia clínica)" htmlFor="fc-notas">
            <textarea id="fc-notas" rows={2} className="atx-campo" value={notas} maxLength={500} onChange={(e) => setNotas(e.target.value)} onBlur={() => notas !== (c.notas || '') && guardar({ notas })} />
          </Campo>
          <Interruptor activo={c.no_volver} onChange={(v) => guardar({ no_volver: v }, v ? 'No le vamos a escribir más' : 'Listo')}
            etiqueta="No escribirle más" ayuda='No le llegan los avisos de "volvé". Los recordatorios de un turno que saca igual le llegan.' />
          <div>
            <h3 className="mb-2 text-sm font-semibold">Historial ({c.historial.length})</h3>
            {!c.historial.length ? <p className="text-sm text-atx-suave">Sin turnos todavía.</p> : (
              <ul className="divide-y divide-atx-borde text-sm">
                {c.historial.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span><span className="atx-mono">{cuando(t.inicio)}</span> · {t.servicio} · {t.profesional}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] ${ESTADOS[t.estado].clase}`}>{ESTADOS[t.estado].texto}{t.precio ? ` · ${plata(t.precio)}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {turnoNuevo && c && <NuevoTurno res={res} inicial={{ cliente: c }} onClose={() => setTurnoNuevo(false)} onListo={() => { setTurnoNuevo(false); cargar(); onCambio(); }} />}
    </Modal>
  );
}

function ListaEspera({ res }: { res: Resumen }) {
  const [lista, setLista] = useState<Espera[] | null>(null);
  const [todas, setTodas] = useState(false);
  const [anotar, setAnotar] = useState(false);
  const cargar = useCallback(async () => {
    try { setLista((await agenda.espera(todas)).espera); } catch (e) { avisar(mensajeDeError(e), 'error'); }
  }, [todas]);
  useEffect(() => { cargar(); }, [cargar]);
  const ESTADO: Record<string, string> = { activa: 'Esperando', avisada: 'Le ofrecimos un lugar', reservo: 'Reservó', vencida: 'Venció', cancelada: 'Quitado' };
  return (
    <Tarjeta titulo="Lista de espera" accion={<div className="flex items-center gap-2"><label className="flex items-center gap-1.5 text-sm text-atx-suave"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Ver historial</label><Boton chico onClick={() => setAnotar(true)}>Anotar</Boton></div>}>
      <p className="mb-3 text-sm text-atx-suave">Cuando se libera un lugar (cancelación, cambio o seña vencida), el bot se lo ofrece al primero de la lista que coincida. Si no responde en {res.ajustes.reglas.espera_minutos} minutos, pasa al siguiente.</p>
      {!lista ? <Cargando /> : !lista.length ? <Vacio titulo="Nadie en la lista de espera" texto='El bot anota solo a quien no encuentra lugar y quiere que le avisen.' /> : (
        <ul className="divide-y divide-atx-borde">
          {lista.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span className="min-w-0">
                <span className="block font-semibold">{e.cliente || 'Sin nombre'} <span className="atx-mono text-xs font-normal text-atx-suave">{telLindo(e.telefono)}</span></span>
                <span className="block text-sm text-atx-suave">{e.servicio}{e.profesional ? ` con ${e.profesional}` : ''}{e.desde ? ` · del ${fechaCorta(e.desde)}${e.hasta ? ` al ${fechaCorta(e.hasta)}` : ''}` : ''}</span>
                {e.estado === 'avisada' && e.oferta_inicio && <span className="block text-xs text-atx-aviso">Ofrecido: {cuando(e.oferta_inicio)} (hasta {e.oferta_vence?.slice(11, 16)})</span>}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-atx-suave">{ESTADO[e.estado] || e.estado}</span>
                {(e.estado === 'activa' || e.estado === 'avisada') && <Boton variante="fantasma" chico onClick={async () => { try { await agenda.quitarEspera(e.id); cargar(); } catch (err) { avisar(mensajeDeError(err), 'error'); } }}>Quitar</Boton>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {anotar && <AnotarEspera res={res} onClose={() => setAnotar(false)} onListo={() => { setAnotar(false); cargar(); }} />}
    </Tarjeta>
  );
}

function AnotarEspera({ res, onClose, onListo }: { res: Resumen; onClose: () => void; onListo: () => void }) {
  const servicios = res.servicios.filter((s) => s.activo);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [servicioId, setServicioId] = useState(servicios[0]?.id ?? 0);
  const [profId, setProfId] = useState<number | ''>('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const guardar = async () => {
    try {
      await agenda.anotarEspera({ cliente: { nombre: nombre.trim(), telefono: telefono.trim() }, servicio_id: servicioId, profesional_id: profId || null, desde: desde || null, hasta: hasta || null });
      avisar('Anotado en la lista de espera', 'ok');
      onListo();
    } catch (e) { avisar(mensajeDeError(e), 'error'); }
  };
  return (
    <Modal titulo="Anotar en la lista de espera" onClose={onClose} pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={!nombre.trim() || !telefono.trim()}>Anotar</Boton></>}>
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo etiqueta="Nombre" htmlFor="ae-n"><input id="ae-n" className="atx-campo" value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
          <Campo etiqueta="WhatsApp" htmlFor="ae-t"><input id="ae-t" className="atx-campo" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} /></Campo>
        </div>
        <Campo etiqueta="Servicio" htmlFor="ae-s"><select id="ae-s" className="atx-campo" value={servicioId} onChange={(e) => setServicioId(Number(e.target.value))}>{servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></Campo>
        <Campo etiqueta="Con quién (opcional)" htmlFor="ae-p"><select id="ae-p" className="atx-campo" value={profId} onChange={(e) => setProfId(e.target.value ? Number(e.target.value) : '')}><option value="">Cualquiera</option>{res.profesionales.filter((p) => p.activo).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></Campo>
        <div className="grid gap-2 sm:grid-cols-2">
          <Campo etiqueta="Desde (opcional)" htmlFor="ae-d"><input id="ae-d" type="date" className="atx-campo" value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
          <Campo etiqueta="Hasta (opcional)" htmlFor="ae-h"><input id="ae-h" type="date" className="atx-campo" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
        </div>
      </div>
    </Modal>
  );
}
