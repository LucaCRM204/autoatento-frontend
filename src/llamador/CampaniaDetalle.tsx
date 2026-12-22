/**
 * Una campaña: progreso en vivo (pausar / reanudar), llamadas con resumen, transcripción y grabación,
 * contactos, configuración (guion, voz, número, reintentos, contestador, horario) y carga de la base.
 */
import { useCallback, useEffect, useState } from 'react';
import { llamador, type Campania, type Contacto, type Llamada, type Metricas, type Resumen, COLOR_RESULTADO, ESTADOS, descargar, fechaHora, usd } from './api';
import { Aviso, Boton, Campo, Chip, Dato, Tarjeta, input } from './ui';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';
import Importar from './Importar';

type Vista = 'llamadas' | 'contactos' | 'configuracion' | 'base';

export default function CampaniaDetalle({ id, res, onVolver }: { id: number; res: Resumen; onVolver: () => void }) {
  const [c, setC] = useState<Campania | null>(null);
  const [m, setM] = useState<Metricas | null>(null);
  const [faltan, setFaltan] = useState<string[]>([]);
  const [llamadas, setLlamadas] = useState<Llamada[]>([]);
  const [vista, setVista] = useState<Vista>('llamadas');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [r, ll] = await Promise.all([llamador.campania(id), llamador.llamadas(id)]);
      setC(r.campania); setM(r.metricas); setFaltan(r.faltan); setLlamadas(ll); setError('');
      if (!r.metricas.contactos) setVista((v) => (v === 'llamadas' ? 'base' : v));
    } catch (e) { setError(mensajeDeError(e, 'No se pudo cargar la campaña')); }
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  // Progreso en vivo mientras llama
  useEffect(() => {
    if (c?.estado !== 'activa' && !m?.en_curso) return undefined;
    const t = setInterval(cargar, 5000);
    return () => clearInterval(t);
  }, [c?.estado, m?.en_curso, cargar]);

  async function accion(a: 'activar' | 'pausar' | 'terminar') {
    if (a === 'terminar' && !(await confirmar({ titulo: 'Terminar la campaña', texto: 'No se va a llamar a nadie más de esta campaña. ¿Seguro?', confirmarTexto: 'Terminar', peligro: true }))) return;
    setOcupado(true);
    try { await llamador.accion(id, a); avisar({ activar: 'Campaña en marcha: llama dentro del horario permitido', pausar: 'Campaña pausada', terminar: 'Campaña terminada' }[a], 'ok'); await cargar(); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setOcupado(false); }
  }

  if (error) return <div className="space-y-2"><Aviso tipo="error">{error}</Aviso><Boton variante="secundario" onClick={onVolver}>Volver</Boton></div>;
  if (!c || !m) return <p className="text-sm text-gray-500">Cargando…</p>;
  const pestanias: Array<{ v: Vista; t: string }> = [{ v: 'llamadas', t: `Llamadas (${m.llamadas})` }, { v: 'contactos', t: `Contactos (${m.contactos})` }, { v: 'configuracion', t: 'Guion y configuración' }, { v: 'base', t: 'Cargar base' }];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <button type="button" onClick={onVolver} className="text-sm text-blue-700 hover:underline">← Campañas</button>
          <div className="flex items-center gap-2"><h3 className="text-xl font-semibold text-gray-900">{c.nombre}</h3><Chip c={ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</Chip></div>
          {c.pausa_motivo && <p className="text-sm text-amber-700">{c.pausa_motivo}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {c.estado === 'activa' && <Boton variante="secundario" disabled={ocupado} onClick={() => accion('pausar')}>Pausar</Boton>}
          {['borrador', 'pausada'].includes(c.estado) && <Boton disabled={ocupado || faltan.length > 0} onClick={() => accion('activar')}>{c.estado === 'pausada' ? 'Reanudar' : 'Arrancar'}</Boton>}
          {c.estado !== 'terminada' && <Boton variante="peligro" disabled={ocupado} onClick={() => accion('terminar')}>Terminar</Boton>}
          <Boton variante="secundario" onClick={() => descargar(`/llamador/campanias/${id}/exportar`, `llamador-${c.nombre}.xlsx`).catch((e) => avisar(mensajeDeError(e), 'error'))}>Exportar a Excel</Boton>
        </div>
      </div>
      {c.estado !== 'activa' && c.estado !== 'terminada' && faltan.length > 0 && (
        <Aviso tipo="alerta"><b>Para arrancar falta:</b><ul className="ml-5 list-disc">{faltan.map((f) => <li key={f}>{f}</li>)}</ul></Aviso>
      )}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-8">
        <Dato t="Contactos" v={m.contactos} sub={`${m.pendientes} por llamar`} />
        <Dato t="En curso" v={m.en_curso} />
        <Dato t="Llamados" v={m.llamadas} />
        <Dato t="Atendidos" v={m.atendidas} />
        <Dato t="Interesados" v={m.interesados} />
        <Dato t="Agendados" v={m.agendados} />
        <Dato t="Minutos" v={m.minutos} sub={usd(m.costo_usd)} />
        <Dato t="Costo por recuperado" v={usd(m.costo_por_recuperado_usd)} />
      </div>
      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {pestanias.map((x) => (
          <button key={x.v} type="button" onClick={() => setVista(x.v)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${vista === x.v ? 'border-blue-600 font-medium text-blue-700' : 'border-transparent text-gray-600'}`}>{x.t}</button>
        ))}
      </div>
      {vista === 'llamadas' && <Llamadas llamadas={llamadas} />}
      {vista === 'contactos' && <Contactos id={id} />}
      {vista === 'configuracion' && <Configuracion c={c} res={res} onGuardada={cargar} />}
      {vista === 'base' && (
        c.estado === 'activa'
          ? <Aviso>Pausá la campaña para cargar más contactos.</Aviso>
          : <Importar campania={c} onCargada={() => { cargar(); setVista('contactos'); }} />
      )}
      {res.cuenta.numeros_prueba.length > 0 && res.proveedor.configurado && <LlamadaPrueba id={id} res={res} onLlamo={cargar} />}
    </div>
  );
}

function Llamadas({ llamadas }: { llamadas: Llamada[] }) {
  const [abierta, setAbierta] = useState<number | null>(null);
  if (!llamadas.length) return <p className="text-sm text-gray-500">Todavía no hay llamadas.</p>;
  return (
    <div className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
      {llamadas.map((l) => (
        <div key={l.id} className="p-3">
          <button type="button" className="flex w-full flex-wrap items-center gap-3 text-left" onClick={() => setAbierta(abierta === l.id ? null : l.id)}>
            <span className="w-32 text-xs text-gray-500">{fechaHora(l.inicio || l.created_at)}</span>
            <span className="min-w-[160px] flex-1 text-sm"><b>{l.nombre || 'Sin nombre'}</b> <span className="text-gray-500">{l.telefono_formato}</span>{l.intento > 1 && <span className="text-xs text-gray-400"> · intento {l.intento}</span>}</span>
            {l.resultado ? <Chip c={COLOR_RESULTADO[l.resultado] || 'bg-gray-100'}>{l.resultado_texto}</Chip> : <Chip c="bg-blue-50 text-blue-700">{l.estado === 'en_curso' ? 'En curso' : 'Llamando…'}</Chip>}
            {l.puntaje != null && <span className="text-xs text-gray-600">interés {l.puntaje}</span>}
            <span className="text-xs text-gray-500">{l.duracion_seg ? `${Math.floor(l.duracion_seg / 60)}:${String(l.duracion_seg % 60).padStart(2, '0')}` : ''}</span>
            {l.alertas.length > 0 && <span title={l.alertas.join('\n')} className="text-xs text-red-600">⚠</span>}
            {l.es_prueba && <Chip c="bg-purple-100 text-purple-700">Prueba</Chip>}
          </button>
          {abierta === l.id && <DetalleLlamada id={l.id} />}
        </div>
      ))}
    </div>
  );
}

function DetalleLlamada({ id }: { id: number }) {
  const [l, setL] = useState<Llamada | null>(null);
  const [audio, setAudio] = useState<string | null>(null);
  const [cargandoAudio, setCargandoAudio] = useState(false);
  useEffect(() => { llamador.llamada(id).then(setL).catch((e) => avisar(mensajeDeError(e), 'error')); }, [id]);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);
  if (!l) return <p className="mt-2 text-sm text-gray-500">Cargando…</p>;
  return (
    <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3 text-sm">
      {l.resumen && <p><b>Resumen:</b> {l.resumen}</p>}
      {l.volver_at && <p><b>Volver a llamar:</b> {fechaHora(l.volver_at)}</p>}
      {l.alertas.map((a) => <Aviso key={a} tipo="error">{a}</Aviso>)}
      <p className="text-xs text-gray-500">{[l.transferida && 'Se pasó a una persona', l.acepta_whatsapp && 'Aceptó seguir por WhatsApp', l.motivo_corte && `Corte: ${l.motivo_corte}`, l.costo_usd != null && `Costo ${usd(l.costo_usd)}`, l.lead_id && `Lead #${l.lead_id}`].filter(Boolean).join(' · ')}</p>
      {l.tiene_grabacion && (audio
        ? <audio controls src={audio} className="w-full" />
        : <Boton variante="secundario" disabled={cargandoAudio} onClick={async () => { setCargandoAudio(true); try { setAudio(await llamador.grabacion(id)); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setCargandoAudio(false); } }}>{cargandoAudio ? 'Cargando…' : '▶ Escuchar grabación'}</Boton>)}
      {l.grabacion_borrada_at && <p className="text-xs text-gray-500">La grabación se borró el {fechaHora(l.grabacion_borrada_at)} (retención de la cuenta).</p>}
      {l.transcripcion && (
        <details><summary className="cursor-pointer text-blue-700">Transcripción</summary>
          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
            {l.transcripcion.split('\n').filter(Boolean).map((x, i) => {
              const agente = /^Agent:/i.test(x);
              return <p key={i} className={agente ? 'text-gray-800' : 'text-blue-900'}><b>{agente ? 'Agente' : 'Persona'}:</b> {x.replace(/^(Agent|User):\s*/i, '')}</p>;
            })}
          </div>
        </details>
      )}
    </div>
  );
}

function Contactos({ id }: { id: number }) {
  const [estado, setEstado] = useState('');
  const [lista, setLista] = useState<Contacto[] | null>(null);
  useEffect(() => { llamador.contactos(id, estado).then(setLista).catch((e) => avisar(mensajeDeError(e), 'error')); }, [id, estado]);
  const EXCL: Record<string, string> = { no_llame: 'Registro No Llame', no_llamar: 'Pidió no llamar', manual: 'A mano', error: 'Error' };
  return (
    <div className="space-y-2">
      <select className={`${input} w-48`} value={estado} onChange={(e) => setEstado(e.target.value)}>
        <option value="">Todos</option><option value="pendiente">Por llamar</option><option value="llamando">Llamando</option><option value="terminado">Terminados</option><option value="excluido">Excluidos</option>
      </select>
      {!lista ? <p className="text-sm text-gray-500">Cargando…</p> : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="p-2">Nombre</th><th className="p-2">Teléfono</th><th className="p-2">Consultó</th><th className="p-2">Estado</th><th className="p-2">Intentos</th><th className="p-2">Próximo intento</th></tr></thead>
            <tbody>
              {lista.map((k) => (
                <tr key={k.id} className="border-t border-gray-100">
                  <td className="p-2">{k.nombre || '—'}</td><td className="p-2">{k.telefono_formato}</td><td className="p-2">{String(k.contexto?.consulta || '')}</td>
                  <td className="p-2">{k.resultado_texto ? <Chip c={COLOR_RESULTADO[k.resultado || ''] || 'bg-gray-100'}>{k.resultado_texto}</Chip> : k.estado === 'excluido' ? `Excluido (${EXCL[k.excluido_motivo || ''] || k.excluido_motivo})` : k.estado}</td>
                  <td className="p-2">{k.intentos}</td><td className="p-2">{k.estado === 'pendiente' ? (k.proximo_at ? fechaHora(k.proximo_at) : 'Apenas se pueda') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.length === 500 && <p className="p-2 text-xs text-gray-500">Se muestran los primeros 500 (exportá a Excel para ver todos).</p>}
        </div>
      )}
    </div>
  );
}

function Configuracion({ c, res, onGuardada }: { c: Campania; res: Resumen; onGuardada: () => void }) {
  const [f, setF] = useState({ ...c, guion: c.guion_auto ? '' : c.guion });
  const [sabado, setSabado] = useState(!!c.horario.sabado);
  const [guardando, setGuardando] = useState(false);
  const set = (k: keyof Campania, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  async function guardar() {
    setGuardando(true);
    try {
      await llamador.guardar(c.id, {
        nombre: f.nombre, objetivo: f.objetivo, detalle_objetivo: f.detalle_objetivo, guion: f.guion || '', voz: f.voz, numero_saliente: f.numero_saliente,
        simultaneas: Number(f.simultaneas), max_intentos: Number(f.max_intentos), max_duracion_seg: Number(f.max_duracion_seg), contestador: f.contestador,
        mensaje_contestador: f.mensaje_contestador, transferir_a: f.transferir_a, vendedor_id: f.vendedor_id,
        horario: { semana: f.horario.semana, sabado: sabado ? (f.horario.sabado || { desde: '09:00', hasta: '13:00' }) : null },
      });
      avisar('Campaña guardada', 'ok');
      onGuardada();
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setGuardando(false); }
  }
  const editable = c.estado !== 'terminada';
  return (
    <div className="space-y-4">
      <Tarjeta titulo="Guion">
        <div className="space-y-3">
          <Aviso><b>Siempre dice al atender:</b> “{res.apertura.replace('{{nombre}}', 'Juan')}”</Aviso>
          <div className="grid gap-3 md:grid-cols-2">
            <Campo t="Objetivo"><select className={input} value={f.objetivo} onChange={(e) => set('objetivo', e.target.value)}>{res.objetivos.map((o) => <option key={o.key} value={o.key}>{o.nombre}</option>)}</select></Campo>
            <Campo t="Qué ofrecer o a qué invitar"><input className={input} value={f.detalle_objetivo || ''} onChange={(e) => set('detalle_objetivo', e.target.value)} /></Campo>
          </div>
          <Campo t="Guion (editable)" ayuda={<>Vacío = se arma solo con la información del negocio (Configuración → Información del negocio, la misma del bot) y el objetivo. Podés usar {'{{nombre}}'}, {'{{consulta}}'}, {'{{cuando}}'}, {'{{con_quien}}'}.</>}>
            <textarea className={`${input} h-48 font-mono text-xs`} value={f.guion || ''} placeholder={c.guion_auto ? c.guion : ''} onChange={(e) => set('guion', e.target.value)} />
          </Campo>
          <details className="text-xs text-gray-600"><summary className="cursor-pointer">Reglas fijas del agente (no se editan)</summary><pre className="mt-2 whitespace-pre-wrap">{res.reglas}</pre></details>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Configuración">
        <div className="grid gap-3 md:grid-cols-3">
          <Campo t="Nombre"><input className={input} value={f.nombre} onChange={(e) => set('nombre', e.target.value)} /></Campo>
          <Campo t="Voz"><select className={input} value={f.voz || ''} onChange={(e) => set('voz', e.target.value || null)}>{res.cuenta.voces.length ? res.cuenta.voces.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>) : <option value="">La de Alluma CRM</option>}</select></Campo>
          <Campo t="Número saliente"><select className={input} value={f.numero_saliente || ''} onChange={(e) => set('numero_saliente', e.target.value || null)}>{res.cuenta.numeros_salientes.length ? res.cuenta.numeros_salientes.map((n) => <option key={n.numero} value={n.numero}>{n.formato}</option>) : <option value="">Lo habilita Alluma CRM</option>}</select></Campo>
          <Campo t="Llamadas simultáneas"><input type="number" min={1} max={res.cuenta.max_simultaneas} className={input} value={f.simultaneas} onChange={(e) => set('simultaneas', e.target.value)} /></Campo>
          <Campo t="Intentos por número" ayuda="Máximo 3, cada uno en una franja distinta (mañana, tarde, noche)."><input type="number" min={1} max={3} className={input} value={f.max_intentos} onChange={(e) => set('max_intentos', e.target.value)} /></Campo>
          <Campo t="Duración máxima (minutos)"><input type="number" min={1} max={10} className={input} value={Math.round(f.max_duracion_seg / 60)} onChange={(e) => set('max_duracion_seg', Number(e.target.value) * 60)} /></Campo>
          <Campo t="Si atiende el contestador"><select className={input} value={f.contestador} onChange={(e) => set('contestador', e.target.value)}><option value="cortar">Cortar</option><option value="mensaje">Dejar un mensaje corto</option></select></Campo>
          {f.contestador === 'mensaje' && <Campo t="Mensaje para el contestador"><input className={input} maxLength={300} value={f.mensaje_contestador || ''} onChange={(e) => set('mensaje_contestador', e.target.value)} placeholder="Hola, te llamamos de … Si querés, escribinos por WhatsApp." /></Campo>}
          <Campo t="Pasar la llamada en vivo a" ayuda="Si la persona quiere hablar con alguien. Vacío = se agenda un llamado."><input className={input} value={f.transferir_a || ''} onChange={(e) => set('transferir_a', e.target.value || null)} placeholder="11 4000-1234" /></Campo>
          <Campo t="Tareas para"><select className={input} value={f.vendedor_id || ''} onChange={(e) => set('vendedor_id', e.target.value ? Number(e.target.value) : null)}><option value="">El vendedor del lead (o el dueño)</option>{res.usuarios.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Campo>
          <Campo t="Lunes a viernes" ayuda="Dentro de 9 a 20 (Ley 26.951).">
            <div className="flex gap-2"><input type="time" className={input} value={f.horario.semana.desde} onChange={(e) => set('horario', { ...f.horario, semana: { ...f.horario.semana, desde: e.target.value } })} /><input type="time" className={input} value={f.horario.semana.hasta} onChange={(e) => set('horario', { ...f.horario, semana: { ...f.horario.semana, hasta: e.target.value } })} /></div>
          </Campo>
          <Campo t="Sábados" ayuda="Dentro de 9 a 13. Nunca domingos ni feriados.">
            <label className="mb-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={sabado} onChange={(e) => setSabado(e.target.checked)} /> Llamar los sábados</label>
            {sabado && <div className="flex gap-2"><input type="time" className={input} value={f.horario.sabado?.desde || '09:00'} onChange={(e) => set('horario', { ...f.horario, sabado: { desde: e.target.value, hasta: f.horario.sabado?.hasta || '13:00' } })} /><input type="time" className={input} value={f.horario.sabado?.hasta || '13:00'} onChange={(e) => set('horario', { ...f.horario, sabado: { desde: f.horario.sabado?.desde || '09:00', hasta: e.target.value } })} /></div>}
          </Campo>
        </div>
        {editable && <div className="mt-4"><Boton disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</Boton></div>}
      </Tarjeta>
    </div>
  );
}

function LlamadaPrueba({ id, res, onLlamo }: { id: number; res: Resumen; onLlamo: () => void }) {
  const [numero, setNumero] = useState(res.cuenta.numeros_prueba[0]?.numero || '');
  const [llamando, setLlamando] = useState(false);
  return (
    <Tarjeta titulo="Llamada de prueba">
      <p className="mb-2 text-sm text-gray-600">Una llamada real, solo a un número de prueba cargado por el administrador de Alluma CRM. Respeta el horario y el tope de gasto.</p>
      <div className="flex flex-wrap gap-2">
        <select className={`${input} w-56`} value={numero} onChange={(e) => setNumero(e.target.value)}>{res.cuenta.numeros_prueba.map((n) => <option key={n.numero} value={n.numero}>{n.formato}</option>)}</select>
        <Boton disabled={llamando || !numero} onClick={async () => { setLlamando(true); try { const r = await llamador.prueba(id, numero); avisar(r.mensaje, 'ok'); onLlamo(); } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setLlamando(false); } }}>📞 Llamar ahora</Boton>
      </div>
    </Tarjeta>
  );
}
