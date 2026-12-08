/** Diálogos de un turno: cargar uno nuevo (a mano) y ver / mover / cancelar / marcar uno existente. */
import { useEffect, useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { agenda, type Cliente, type Disponible, type Resumen, type Turno } from './api';
import { ESTADOS, ORIGEN, cuando, fechaCorta, fechaDe, horaDe, masMinutos, ahoraEn, plata, telLindo } from './formato';
import { Boton, Campo, Modal } from './ui';
import { avisar, confirmar, mensajeDeError, pedirTexto } from '../ui/avisos';
import { LinkCopiable } from '../components/LinkCopiable';

function HorariosLibres({ servicioId, profesionalId, fecha, onElegir, elegido, excluirTurnoId }: { servicioId: number | null; profesionalId: number | null; fecha: string; onElegir: (d: Disponible) => void; elegido?: string; excluirTurnoId?: number }) {
  const [lista, setLista] = useState<Disponible[] | null>(null);
  useEffect(() => {
    if (!servicioId || !fecha) { setLista(null); return; }
    let vivo = true;
    setLista(null);
    agenda.disponibles({ servicio_id: servicioId, profesional_id: profesionalId, desde: fecha, dias: 1, excluir_turno_id: excluirTurnoId })
      .then((r) => { if (vivo) setLista(r.disponibles); })
      .catch(() => { if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [servicioId, profesionalId, fecha, excluirTurnoId]);
  if (!servicioId) return null;
  if (!lista) return <p className="text-xs text-atx-suave">Buscando horarios libres…</p>;
  if (!lista.length) return <p className="text-xs text-atx-suave">No hay horarios libres ese día en la agenda. Igual podés cargarlo a mano con una hora.</p>;
  const vistos = new Set<string>();
  return (
    <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto" aria-label="Horarios libres">
      {lista.filter((d) => { const k = `${d.inicio}-${d.profesional_id}`; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 60).map((d) => {
        const sel = elegido === `${horaDe(d.inicio)}|${d.profesional_id}`;
        return (
          <button key={`${d.inicio}-${d.profesional_id}`} type="button" onClick={() => onElegir(d)}
            className={`atx-mono rounded-lg border px-2 py-1 text-xs ${sel ? 'border-atx-rojo bg-atx-rojo text-white' : 'border-atx-borde hover:border-atx-rojo'}`}>
            {horaDe(d.inicio)}{profesionalId ? '' : ` · ${d.profesional}`}
          </button>
        );
      })}
    </div>
  );
}

export function NuevoTurno({ res, inicial, onClose, onListo }: { res: Resumen; inicial: { fecha?: string; hora?: string; profesional_id?: number; cliente?: Cliente }; onClose: () => void; onListo: (t: Turno) => void }) {
  const servicios = res.servicios.filter((s) => s.activo && s.profesionales.length);
  const profs = res.profesionales.filter((p) => p.activo);
  const [q, setQ] = useState('');
  const [encontrados, setEncontrados] = useState<Cliente[]>([]);
  const [cliente, setCliente] = useState<Cliente | null>(inicial.cliente || null);
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [servicioId, setServicioId] = useState<number | null>(() => {
    const deProf = inicial.profesional_id ? servicios.find((s) => s.profesionales.includes(inicial.profesional_id!)) : null;
    return (deProf || servicios[0])?.id ?? null;
  });
  const [profId, setProfId] = useState<number | null>(inicial.profesional_id ?? null);
  const [fecha, setFecha] = useState(inicial.fecha || res.hoy);
  const [hora, setHora] = useState(inicial.hora || '');
  const [sobreturno, setSobreturno] = useState(false);
  const [pedirSena, setPedirSena] = useState(false);
  const [avisarCliente, setAvisarCliente] = useState(true);
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const servicio = servicios.find((s) => s.id === servicioId) || null;
  const profsDelServicio = profs.filter((p) => !servicio || servicio.profesionales.includes(p.id));

  useEffect(() => {
    if (profId && servicio && !servicio.profesionales.includes(profId)) setProfId(null);
  }, [servicio, profId]);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) { setEncontrados([]); return; }
    const t = window.setTimeout(() => {
      agenda.clientes(texto).then((r) => setEncontrados(r.clientes.slice(0, 6))).catch(() => setEncontrados([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const guardar = async () => {
    if (!servicioId) return avisar('Elegí un servicio', 'error');
    if (!profId) return avisar('Elegí quién atiende', 'error');
    if (!hora) return avisar('Elegí la hora', 'error');
    if (!cliente && !nombre.trim()) return avisar('Poné el nombre del cliente', 'error');
    setEnviando(true);
    try {
      const r = await agenda.crearTurno({
        ...(cliente ? { cliente_id: cliente.id } : { cliente: { nombre: nombre.trim(), telefono: telefono.trim() || null } }),
        servicio_id: servicioId, profesional_id: profId, inicio: `${fecha} ${hora}`, sobreturno, pedir_sena: pedirSena,
        avisar_cliente: avisarCliente && !!(cliente?.telefono || telefono.trim()), notas: notas.trim() || undefined,
      });
      avisar(`Turno cargado: ${fechaCorta(fecha)} ${hora}`, 'ok');
      onListo(r.turno);
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo cargar el turno'), 'error');
    } finally {
      setEnviando(false);
    }
  };

  const conTelefono = !!(cliente?.telefono || telefono.trim());
  return (
    <Modal titulo="Nuevo turno" onClose={onClose} ancho="max-w-xl"
      pie={<><Boton variante="secundario" onClick={onClose}>Cancelar</Boton><Boton onClick={guardar} disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar turno'}</Boton></>}>
      <div className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-semibold">Cliente</legend>
          {cliente ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-atx-borde bg-atx-panel2 px-3 py-2">
              <div><div className="font-semibold">{cliente.nombre || 'Sin nombre'}</div><div className="atx-mono text-xs text-atx-suave">{telLindo(cliente.telefono)}</div></div>
              <Boton variante="fantasma" chico onClick={() => setCliente(null)}>Cambiar</Boton>
            </div>
          ) : (
            <>
              <input className="atx-campo" placeholder="Buscar cliente por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
              {encontrados.length > 0 && (
                <ul className="divide-y divide-atx-borde overflow-hidden rounded-xl border border-atx-borde">
                  {encontrados.map((c) => (
                    <li key={c.id}><button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-atx-panel2" onClick={() => { setCliente(c); setQ(''); }}>
                      <span>{c.nombre || 'Sin nombre'}</span><span className="atx-mono text-xs text-atx-suave">{telLindo(c.telefono)}</span>
                    </button></li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-atx-suave">¿Cliente nuevo? Completá los datos:</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input className="atx-campo" placeholder="Nombre y apellido" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre del cliente" />
                <input className="atx-campo" placeholder="WhatsApp (ej. 11 5555 1234)" inputMode="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} aria-label="Teléfono del cliente" />
              </div>
            </>
          )}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Servicio" htmlFor="nt-serv">
            <select id="nt-serv" className="atx-campo" value={servicioId ?? ''} onChange={(e) => setServicioId(Number(e.target.value) || null)}>
              {servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre} · {s.duracion_min} min{s.precio ? ` · ${plata(s.precio)}` : ''}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Quién atiende" htmlFor="nt-prof">
            <select id="nt-prof" className="atx-campo" value={profId ?? ''} onChange={(e) => setProfId(Number(e.target.value) || null)}>
              <option value="">Elegí…</option>
              {profsDelServicio.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Día" htmlFor="nt-fecha"><input id="nt-fecha" type="date" className="atx-campo" value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
          <Campo etiqueta="Hora" htmlFor="nt-hora"><input id="nt-hora" type="time" step={300} className="atx-campo" value={hora} onChange={(e) => setHora(e.target.value)} /></Campo>
        </div>
        <div>
          <p className="mb-1.5 text-sm text-atx-suave">Horarios libres ese día</p>
          <HorariosLibres servicioId={servicioId} profesionalId={profId} fecha={fecha} elegido={`${hora}|${profId}`}
            onElegir={(d) => { setHora(horaDe(d.inicio)); setProfId(d.profesional_id); }} />
        </div>
        {servicio?.indicaciones && <p className="rounded-xl bg-atx-panel2 px-3 py-2 text-sm">Indicaciones: {servicio.indicaciones}</p>}
        <div className="space-y-1.5 text-sm">
          {res.ajustes.reglas.sobreturnos && <label className="flex items-center gap-2"><input type="checkbox" checked={sobreturno} onChange={(e) => setSobreturno(e.target.checked)} /> Sobreturno (aunque se pise con otro)</label>}
          {!!servicio?.sena_monto && res.integraciones.mercadopago.conectado && (
            <label className="flex items-center gap-2"><input type="checkbox" checked={pedirSena} onChange={(e) => setPedirSena(e.target.checked)} /> Pedir seña de {plata(servicio.sena_monto)} con Mercado Pago</label>
          )}
          <label className={`flex items-center gap-2 ${conTelefono ? '' : 'opacity-50'}`}><input type="checkbox" disabled={!conTelefono} checked={avisarCliente && conTelefono} onChange={(e) => setAvisarCliente(e.target.checked)} /> Mandarle la confirmación por WhatsApp</label>
        </div>
        <Campo etiqueta="Notas internas (opcional)" htmlFor="nt-notas"><textarea id="nt-notas" rows={2} className="atx-campo" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} /></Campo>
      </div>
    </Modal>
  );
}

export function DetalleTurno({ res, turno, onClose, onCambio, onAbrirCharla }: { res: Resumen; turno: Turno; onClose: () => void; onCambio: () => void; onAbrirCharla?: (tel: string) => void }) {
  const [t, setT] = useState(turno);
  const [moviendo, setMoviendo] = useState(false);
  const [fecha, setFecha] = useState(fechaDe(turno.inicio));
  const [hora, setHora] = useState(horaDe(turno.inicio));
  const [profId, setProfId] = useState<number>(turno.profesional_id);
  const [ocupado, setOcupado] = useState(false);
  const activo = t.estado === 'confirmado' || t.estado === 'pendiente_sena';
  // Igual que el backend: "Asistió" / "No vino" se pueden marcar desde una hora antes del turno (hora del negocio)
  const llego = useMemo(() => t.inicio.slice(0, 16) <= masMinutos(ahoraEn(res.zona), 60).slice(0, 16) || fechaDe(t.inicio) < res.hoy, [t.inicio, res.hoy, res.zona]);
  const serv = res.servicios.find((s) => s.id === t.servicio_id);
  const profs = res.profesionales.filter((p) => p.activo && (!serv || serv.profesionales.includes(p.id)));

  const hacer = async (fn: () => Promise<{ turno: Turno }>, ok: string) => {
    setOcupado(true);
    try {
      const r = await fn();
      setT(r.turno);
      avisar(ok, 'ok');
      onCambio();
    } catch (e) {
      avisar(mensajeDeError(e), 'error');
    } finally {
      setOcupado(false);
    }
  };
  const cancelar = async () => {
    const motivo = await pedirTexto({ titulo: '¿Cancelar el turno?', texto: `${t.cliente || 'Cliente'} · ${t.servicio} · ${cuando(t.inicio)}. Si hay alguien en la lista de espera, se le ofrece el lugar.`, confirmarTexto: 'Cancelar turno', cancelarTexto: 'Volver', peligro: true, campo: { placeholder: 'Motivo (opcional)', opcional: true } });
    if (motivo === null) return;
    const avisarle = !!t.cliente_telefono && await confirmar({ titulo: '¿Le avisamos al cliente por WhatsApp?', texto: 'Le llega un mensaje diciendo que el turno se canceló.', confirmarTexto: 'Sí, avisarle', cancelarTexto: 'No' });
    await hacer(() => agenda.cancelar(t.id, { motivo: motivo || undefined, avisar_cliente: avisarle }), 'Turno cancelado');
  };

  const e = ESTADOS[t.estado];
  return (
    <Modal titulo="Turno" onClose={onClose} ancho="max-w-lg"
      pie={activo ? (
        <>
          <Boton variante="peligro" onClick={cancelar} disabled={ocupado}>Cancelar turno</Boton>
          <Boton variante="secundario" onClick={() => setMoviendo((v) => !v)} disabled={ocupado}>{moviendo ? 'No mover' : 'Mover'}</Boton>
          {t.estado === 'pendiente_sena' && <Boton variante="secundario" onClick={() => hacer(() => agenda.estado(t.id, 'confirmado'), 'Turno confirmado')} disabled={ocupado}>Seña cobrada</Boton>}
          {llego && <Boton variante="secundario" onClick={() => hacer(() => agenda.estado(t.id, 'no_vino'), 'Marcado: no vino')} disabled={ocupado}>No vino</Boton>}
          {llego && <Boton onClick={() => hacer(() => agenda.estado(t.id, 'asistio'), 'Marcado: asistió')} disabled={ocupado}>Asistió</Boton>}
        </>
      ) : (t.estado === 'asistio' || t.estado === 'no_vino') ? (
        <Boton variante="secundario" onClick={() => hacer(() => agenda.estado(t.id, t.estado === 'asistio' ? 'no_vino' : 'asistio'), 'Estado corregido')} disabled={ocupado}>
          Corregir: {t.estado === 'asistio' ? 'no vino' : 'asistió'}
        </Boton>
      ) : undefined}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${e.clase}`}>{e.texto}</span>
          <span className="text-xs text-atx-suave">{ORIGEN[t.origen] || t.origen}{t.fuera_horario ? ' (fuera de horario)' : ''}</span>
          {t.respuesta_recordatorio && <span className="text-xs text-atx-suave">· Recordatorio: {t.respuesta_recordatorio === 'confirmo' ? 'confirmó' : t.respuesta_recordatorio === 'cancelo' ? 'canceló' : 'reprogramó'}</span>}
        </div>
        <div>
          <div className="text-lg font-bold">{t.cliente || 'Sin nombre'}</div>
          {t.cliente_telefono && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-atx-suave">
              <span className="atx-mono">{telLindo(t.cliente_telefono)}</span>
              {onAbrirCharla && <button type="button" className="inline-flex items-center gap-1 text-atx-rojo-claro hover:underline" onClick={() => onAbrirCharla(t.cliente_telefono!)}><MessageCircle size={14} /> Ver charla</button>}
            </div>
          )}
        </div>
        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-atx-suave">Cuándo</dt><dd className="atx-mono">{cuando(t.inicio)} a {horaDe(t.fin)}</dd>
          <dt className="text-atx-suave">Servicio</dt><dd>{t.servicio}{t.precio ? ` · ${plata(t.precio)}` : ''}</dd>
          <dt className="text-atx-suave">Atiende</dt><dd>{t.profesional}</dd>
          {t.sena_monto && <><dt className="text-atx-suave">Seña</dt><dd>{plata(t.sena_monto)} {t.sena_pagada_at ? '· pagada' : t.sena_vence ? `· vence ${cuando(t.sena_vence)}` : ''}</dd></>}
          {t.indicaciones && <><dt className="text-atx-suave">Indicaciones</dt><dd>{t.indicaciones}</dd></>}
          {t.notas && <><dt className="text-atx-suave">Notas</dt><dd>{t.notas}</dd></>}
          {t.estado === 'cancelado' && <><dt className="text-atx-suave">Cancelado</dt><dd>{t.cancelado_por === 'cliente' ? 'por el cliente' : t.cancelado_por === 'sistema' ? 'automático' : 'por el negocio'}{t.motivo_cancelacion ? ` · ${t.motivo_cancelacion}` : ''}</dd></>}
        </dl>
        {t.estado === 'pendiente_sena' && t.sena_link && <LinkCopiable link={t.sena_link} ayuda="Link de pago de la seña (Mercado Pago)" />}
        {activo && !llego && <p className="text-xs text-atx-suave">"Asistió" y "No vino" se marcan desde una hora antes del turno.</p>}
        {moviendo && activo && (
          <div className="space-y-3 rounded-xl border border-atx-borde p-3">
            <div className="grid gap-2 sm:grid-cols-3">
              <Campo etiqueta="Día" htmlFor="mv-fecha"><input id="mv-fecha" type="date" className="atx-campo" value={fecha} onChange={(ev) => setFecha(ev.target.value)} /></Campo>
              <Campo etiqueta="Hora" htmlFor="mv-hora"><input id="mv-hora" type="time" step={300} className="atx-campo" value={hora} onChange={(ev) => setHora(ev.target.value)} /></Campo>
              <Campo etiqueta="Atiende" htmlFor="mv-prof">
                <select id="mv-prof" className="atx-campo" value={profId} onChange={(ev) => setProfId(Number(ev.target.value))}>
                  {profs.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </Campo>
            </div>
            <HorariosLibres servicioId={t.servicio_id} profesionalId={profId} fecha={fecha} excluirTurnoId={t.id} elegido={`${hora}|${profId}`} onElegir={(d) => { setHora(horaDe(d.inicio)); setProfId(d.profesional_id); }} />
            <Boton onClick={() => hacer(() => agenda.moverTurno(t.id, { inicio: `${fecha} ${hora}`, profesional_id: profId }), 'Turno movido')} disabled={ocupado}>Mover a {fechaCorta(fecha)} {hora}</Boton>
          </div>
        )}
      </div>
    </Modal>
  );
}
