/**
 * Agenda de turnos: vista día (una columna por profesional) y semana (un profesional), cargar
 * turnos a mano (llamada o presencial), moverlos (arrastrando o desde el turno), cambiar el estado
 * (asistió / no vino / seña cobrada) y cancelar. Se actualiza sola cada 30 segundos.
 */
import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { agenda, type Bloqueo, type Profesional, type Resumen, type Turno } from './api';
import { DIAS_CORTOS, ESTADOS, fechaCorta, fechaDe, fechaLarga, horaDe, hhmm, lunesDe, minutos, sumarDias, diaSemana } from './formato';
import { Boton, Cargando, Pestanias, Vacio } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';
import { DetalleTurno, NuevoTurno } from './TurnoDialogos';

const PX_MIN = 1.3; // alto de un minuto en la grilla
type Vista = 'dia' | 'semana';
type Columna = { clave: string; fecha: string; prof: Profesional };

export default function Agenda({ res, onAbrirCharla }: { res: Resumen; onAbrirCharla?: (tel: string) => void }) {
  const activos = useMemo(() => res.profesionales.filter((p) => p.activo), [res.profesionales]);
  const [vista, setVista] = useState<Vista>('dia');
  const [fecha, setFecha] = useState(res.hoy);
  const [profId, setProfId] = useState<number | null>(null); // null = todos (vista día)
  const [datos, setDatos] = useState<{ turnos: Turno[]; bloqueos: Bloqueo[]; feriados: Array<{ fecha: string; feriado: string }> } | null>(null);
  const [error, setError] = useState('');
  const [verCancelados, setVerCancelados] = useState(false);
  const [nuevo, setNuevo] = useState<null | { fecha?: string; hora?: string; profesional_id?: number }>(null);
  const [abierto, setAbierto] = useState<Turno | null>(null);

  const profSemana = profId ?? activos[0]?.id ?? null;
  const desde = vista === 'dia' ? fecha : lunesDe(fecha);
  const hasta = sumarDias(desde, vista === 'dia' ? 1 : 7);

  const cargar = useCallback(async () => {
    try {
      const r = await agenda.turnos(desde, hasta, vista === 'semana' ? profSemana : null);
      setDatos(r);
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo cargar la agenda'));
    }
  }, [desde, hasta, vista, profSemana]);

  useEffect(() => {
    cargar();
    const t = window.setInterval(cargar, 30000);
    return () => window.clearInterval(t);
  }, [cargar]);

  const columnas: Columna[] = useMemo(() => {
    if (vista === 'dia') {
      return (profId ? activos.filter((p) => p.id === profId) : activos).map((p) => ({ clave: `${p.id}`, fecha, prof: p }));
    }
    const p = activos.find((x) => x.id === profSemana);
    if (!p) return [];
    return Array.from({ length: 7 }, (_, i) => sumarDias(desde, i)).map((f) => ({ clave: f, fecha: f, prof: p }));
  }, [vista, profId, activos, fecha, desde, profSemana]);

  // Rango de horas: lo que abre cualquiera de las columnas (y los turnos que caigan afuera)
  const [hIni, hFin] = useMemo(() => {
    let a = 24 * 60; let b = 0;
    for (const c of columnas) for (const h of c.prof.horarios.filter((x) => x.dia === diaSemana(c.fecha))) { a = Math.min(a, minutos(h.desde)); b = Math.max(b, minutos(h.hasta)); }
    for (const t of datos?.turnos || []) { a = Math.min(a, minutos(horaDe(t.inicio))); b = Math.max(b, minutos(horaDe(t.fin)) || 24 * 60); }
    if (a >= b) { a = 9 * 60; b = 19 * 60; }
    return [Math.floor(a / 60) * 60, Math.min(24 * 60, Math.ceil(b / 60) * 60)];
  }, [columnas, datos]);

  const paso = res.ajustes.reglas.paso_min || 15;
  const mover = async (t: Turno, col: Columna, min: number) => {
    const inicio = `${col.fecha} ${hhmm(min)}`;
    if (`${inicio}:00` === t.inicio && col.prof.id === t.profesional_id) return;
    try {
      await agenda.moverTurno(t.id, { inicio, profesional_id: col.prof.id });
      avisar(`Turno movido al ${fechaCorta(col.fecha)} a las ${hhmm(min)}`, 'ok');
      cargar();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo mover el turno'), 'error');
    }
  };

  const feriadoDe = (f: string) => datos?.feriados.find((x) => x.fecha === f)?.feriado;
  const turnosDe = (c: Columna) => (datos?.turnos || []).filter((t) => t.profesional_id === c.prof.id && fechaDe(t.inicio) === c.fecha && (verCancelados || t.estado !== 'cancelado'));
  const bloqueosDe = (c: Columna) => (datos?.bloqueos || []).filter((b) => (!b.profesional_id || b.profesional_id === c.prof.id) && b.desde < `${sumarDias(c.fecha, 1)} 00:00:00` && b.hasta > `${c.fecha} 00:00:00`);
  const pendientesSena = (datos?.turnos || []).filter((t) => t.estado === 'pendiente_sena').length;

  if (!activos.length) {
    return <Vacio titulo="Todavía no hay profesionales" texto="Cargá al equipo con sus horarios en Configuración > Equipo para empezar a dar turnos." />;
  }

  return (
    <div className="space-y-3">
      {/* Barra de herramientas */}
      <div className="flex flex-wrap items-center gap-2">
        <Pestanias valor={vista} onChange={setVista} opciones={[{ v: 'dia', t: 'Día' }, { v: 'semana', t: 'Semana' }]} />
        <div className="flex items-center gap-1">
          <button type="button" className="rounded-lg border border-atx-borde p-2 hover:border-atx-rojo" aria-label={vista === 'dia' ? 'Día anterior' : 'Semana anterior'} onClick={() => setFecha(sumarDias(fecha, vista === 'dia' ? -1 : -7))}><ChevronLeft size={18} /></button>
          <Boton variante="secundario" chico onClick={() => setFecha(res.hoy)}>Hoy</Boton>
          <button type="button" className="rounded-lg border border-atx-borde p-2 hover:border-atx-rojo" aria-label={vista === 'dia' ? 'Día siguiente' : 'Semana siguiente'} onClick={() => setFecha(sumarDias(fecha, vista === 'dia' ? 1 : 7))}><ChevronRight size={18} /></button>
          <label className="relative ml-1 inline-flex items-center gap-1 rounded-lg border border-atx-borde px-2 py-1.5 text-sm hover:border-atx-rojo">
            <CalendarDays size={16} aria-hidden="true" />
            <span className="sr-only">Elegir fecha</span>
            <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} className="w-[8.5rem] bg-transparent text-sm outline-none" />
          </label>
        </div>
        <select aria-label="Profesional" className="atx-campo !w-auto !py-1.5 text-sm" value={vista === 'semana' ? String(profSemana ?? '') : String(profId ?? '')}
          onChange={(e) => setProfId(e.target.value ? Number(e.target.value) : null)}>
          {vista === 'dia' && <option value="">Todo el equipo</option>}
          {activos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </select>
        <div className="ml-auto flex items-center gap-2">
          <label className="hidden items-center gap-1.5 text-sm text-atx-suave sm:flex"><input type="checkbox" checked={verCancelados} onChange={(e) => setVerCancelados(e.target.checked)} /> Ver cancelados</label>
          <button type="button" onClick={cargar} className="rounded-lg p-2 text-atx-suave hover:text-atx-texto" aria-label="Actualizar"><RefreshCw size={18} /></button>
          <Boton onClick={() => setNuevo({ fecha: vista === 'dia' ? fecha : undefined, profesional_id: vista === 'semana' ? profSemana ?? undefined : profId ?? undefined })}><Plus size={18} /> Nuevo turno</Boton>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">{vista === 'dia' ? fechaLarga(fecha) : `Semana del ${fechaCorta(desde)} al ${fechaCorta(sumarDias(desde, 6))}`}</h2>
        <p className="atx-mono text-xs text-atx-suave">
          {(datos?.turnos || []).filter((t) => t.estado !== 'cancelado').length} turnos{pendientesSena ? ` · ${pendientesSena} esperando seña` : ''}
        </p>
      </div>
      {vista === 'dia' && feriadoDe(fecha) && (
        <p className="rounded-xl border border-atx-aviso/50 bg-atx-aviso/10 px-3 py-2 text-sm">{feriadoDe(fecha) === 'Cerrado' ? 'Día marcado como cerrado' : `Feriado: ${feriadoDe(fecha)}`}. El bot no da turnos este día (se puede cambiar en Configuración &gt; Feriados).</p>
      )}
      {error && <p className="rounded-xl border border-atx-rojo/50 bg-atx-rojo/10 px-3 py-2 text-sm">{error} <button type="button" className="underline" onClick={cargar}>Reintentar</button></p>}
      {!datos && !error && <Cargando />}

      {datos && (
        <div className="overflow-x-auto rounded-2xl border border-atx-borde bg-atx-panel" data-testid="grilla-agenda">
          <div className="flex min-w-full" style={{ minWidth: `${56 + columnas.length * (vista === 'dia' ? 170 : 120)}px` }}>
            {/* Horas */}
            <div className="sticky left-0 z-20 w-14 shrink-0 border-r border-atx-borde bg-atx-panel">
              <div className="h-12 border-b border-atx-borde" />
              <div className="relative" style={{ height: (hFin - hIni) * PX_MIN }}>
                {Array.from({ length: (hFin - hIni) / 60 }, (_, i) => (
                  <div key={i} className="atx-mono absolute right-1 -translate-y-2 text-[11px] text-atx-suave" style={{ top: i * 60 * PX_MIN }}>{hhmm(hIni + i * 60)}</div>
                ))}
              </div>
            </div>
            {columnas.map((c) => (
              <ColumnaAgenda key={c.clave} c={c} vista={vista} hIni={hIni} hFin={hFin} paso={paso} hoy={res.hoy}
                feriado={feriadoDe(c.fecha)} turnos={turnosDe(c)} bloqueos={bloqueosDe(c)}
                onVacio={(min) => setNuevo({ fecha: c.fecha, hora: hhmm(min), profesional_id: c.prof.id })}
                onTurno={setAbierto} onSoltar={(t, min) => mover(t, c, min)}
                onTitulo={vista === 'semana' ? () => { setVista('dia'); setFecha(c.fecha); setProfId(null); } : undefined} />
            ))}
          </div>
        </div>
      )}
      <p className="text-xs text-atx-suave">Tocá un horario libre para cargar un turno. En la computadora, arrastrá un turno para moverlo.</p>

      {nuevo && <NuevoTurno res={res} inicial={nuevo} onClose={() => setNuevo(null)} onListo={() => { setNuevo(null); cargar(); }} />}
      {abierto && <DetalleTurno res={res} turno={abierto} onClose={() => setAbierto(null)} onCambio={() => { setAbierto(null); cargar(); }} onAbrirCharla={onAbrirCharla} />}
    </div>
  );
}

function ColumnaAgenda({ c, vista, hIni, hFin, paso, hoy, feriado, turnos, bloqueos, onVacio, onTurno, onSoltar, onTitulo }: {
  c: Columna; vista: Vista; hIni: number; hFin: number; paso: number; hoy: string; feriado?: string; turnos: Turno[]; bloqueos: Bloqueo[];
  onVacio: (min: number) => void; onTurno: (t: Turno) => void; onSoltar: (t: Turno, min: number) => void; onTitulo?: () => void;
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const franjas = c.prof.horarios.filter((h) => h.dia === diaSemana(c.fecha));
  const alto = (hFin - hIni) * PX_MIN;
  const minDe = (y: number) => hIni + Math.max(0, Math.floor(y / PX_MIN / paso) * paso);

  // Carriles: los turnos encimados (sobreturnos) se muestran uno al lado del otro
  const carriles: number[] = [];
  const conCarril = [...turnos].sort((a, b) => a.inicio.localeCompare(b.inicio)).map((t) => {
    let i = carriles.findIndex((fin) => fin <= minutos(horaDe(t.inicio)));
    if (i < 0) { i = carriles.length; carriles.push(0); }
    carriles[i] = minutos(horaDe(t.fin)) || 24 * 60;
    return { t, i };
  });
  const nCarriles = Math.max(1, carriles.length);

  const alSoltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setArrastrando(false);
    const id = Number(e.dataTransfer.getData('text/plain'));
    const w = window as unknown as { __atxArrastre?: Turno; __atxAgarre?: number };
    const t = w.__atxArrastre;
    if (!t || t.id !== id) return;
    const rect = e.currentTarget.getBoundingClientRect();
    onSoltar(t, minDe(e.clientY - rect.top - (w.__atxAgarre || 0)));
  };

  const esHoy = c.fecha === hoy;
  return (
    <div className={`min-w-0 flex-1 border-r border-atx-borde last:border-r-0 ${vista === 'dia' ? 'min-w-[170px]' : 'min-w-[120px]'}`}>
      <div className={`sticky top-0 z-10 flex h-12 items-center justify-center gap-2 border-b border-atx-borde bg-atx-panel px-2 text-center ${esHoy ? 'text-atx-rojo' : ''}`}>
        {vista === 'dia' ? (
          <span className="flex min-w-0 items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.prof.color || '#E63946' }} /><span className="truncate">{c.prof.nombre}</span></span>
        ) : (
          <button type="button" onClick={onTitulo} className="font-semibold hover:underline">{DIAS_CORTOS[diaSemana(c.fecha)]} {Number(c.fecha.slice(8))}/{Number(c.fecha.slice(5, 7))}</button>
        )}
      </div>
      <div className={`relative ${arrastrando ? 'bg-atx-rojo/5' : ''}`} style={{ height: alto, background: feriado ? 'repeating-linear-gradient(45deg, transparent 0 8px, rgba(127,127,127,.08) 8px 16px)' : undefined }}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }} onDragLeave={() => setArrastrando(false)} onDrop={alSoltar}>
        {/* Horario de atención (más claro) */}
        {!feriado && franjas.map((h, i) => (
          <div key={i} className="absolute inset-x-0 bg-atx-panel2" style={{ top: (minutos(h.desde) - hIni) * PX_MIN, height: (minutos(h.hasta) - minutos(h.desde)) * PX_MIN }} />
        ))}
        {/* Líneas de cada hora */}
        {Array.from({ length: (hFin - hIni) / 60 }, (_, i) => <div key={i} className="pointer-events-none absolute inset-x-0 border-t border-atx-borde/60" style={{ top: i * 60 * PX_MIN }} />)}
        {/* Click en un hueco: nuevo turno */}
        <button type="button" className="absolute inset-0 h-full w-full cursor-copy" aria-label={`Nuevo turno con ${c.prof.nombre} el ${fechaCorta(c.fecha)}`}
          onClick={(e) => { const rect = e.currentTarget.getBoundingClientRect(); onVacio(minDe(e.clientY - rect.top)); }} />
        {/* Bloqueos */}
        {bloqueos.map((b) => {
          const a = Math.max(hIni, b.desde.slice(0, 10) < c.fecha ? 0 : minutos(horaDe(b.desde)));
          const z = Math.min(hFin, b.hasta.slice(0, 10) > c.fecha ? 24 * 60 : minutos(horaDe(b.hasta)));
          if (z <= a) return null;
          return (
            <div key={b.id} className="pointer-events-none absolute inset-x-0 flex items-start justify-center overflow-hidden border-y border-atx-borde bg-atx-bg/80 px-1 pt-1 text-center text-[11px] text-atx-suave"
              style={{ top: (a - hIni) * PX_MIN, height: (z - a) * PX_MIN }}>
              {b.tipo === 'vacaciones' ? 'Vacaciones' : b.tipo === 'cierre' ? 'Cerrado' : 'Bloqueado'}{b.motivo ? ` · ${b.motivo}` : ''}
            </div>
          );
        })}
        {/* Turnos */}
        {conCarril.map(({ t, i }) => {
          const ini = minutos(horaDe(t.inicio));
          const fin = minutos(horaDe(t.fin)) || 24 * 60;
          const e = ESTADOS[t.estado];
          return (
            <button key={t.id} type="button" draggable={t.estado === 'confirmado' || t.estado === 'pendiente_sena'}
              onDragStart={(ev) => { ev.dataTransfer.setData('text/plain', String(t.id)); const w = window as unknown as { __atxArrastre?: Turno; __atxAgarre?: number }; w.__atxArrastre = t; w.__atxAgarre = ev.clientY - ev.currentTarget.getBoundingClientRect().top; }}
              onClick={() => onTurno(t)}
              className={`absolute overflow-hidden rounded-lg border px-1.5 py-1 text-left text-xs shadow-sm hover:z-10 hover:ring-2 hover:ring-atx-rojo ${e.clase}`}
              style={{ top: (ini - hIni) * PX_MIN + 1, height: Math.max(22, (fin - ini) * PX_MIN - 2), left: `calc(${(i / nCarriles) * 100}% + 2px)`, width: `calc(${100 / nCarriles}% - 4px)`, borderLeft: `4px solid ${c.prof.color || '#E63946'}` }}
              data-testid="turno">
              <span className="atx-mono block text-[10px] opacity-80">{horaDe(t.inicio)}{t.origen === 'bot' ? ' · bot' : ''}{t.sobreturno ? ' · sobreturno' : ''}</span>
              <span className="block truncate font-semibold text-atx-texto">{t.cliente || 'Sin nombre'}</span>
              <span className="block truncate text-atx-suave">{t.servicio}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
