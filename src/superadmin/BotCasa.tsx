/**
 * Panel → Bot de WhatsApp: el número de PymeAtenta (11 5457-7623) que atiende la página,
 * Google Ads, los avisos de cobro y el soporte. Conexión, avisos para el dueño, horario,
 * entrenamiento, de dónde viene cada prospecto, chats (reactivar/pausar) y una caja de prueba.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Field, Input, Textarea, Aviso, Confirmar } from './ui';
import { fecha, toast } from './formato';
import { ir } from './nav';

type Horario = { dias: number[]; desde: string; hasta: string };
type Datos = {
  tenant: { id: number; slug: string; nombre: string };
  bot_configurado: boolean; tiene_key: boolean; modulo: boolean; cobranzas_whatsapp: boolean;
  conexion: { estado: string | null; telefono: string | null; alcanzable: boolean | null; desde: string | null };
  config: { aviso_whatsapp: string | null; reanudar_horas: number; horario: Horario; horario_guardado: boolean; entrenamiento: Record<string, string>; origenes: Record<string, string[]> };
  secciones: Record<string, string>;
  avisos: { destino: string; en_cola: number; abierto: boolean };
};
type Charla = {
  telefono: string; nombre: string | null; prueba: boolean; modo: 'cliente' | 'ventas'; cuentas: string[] | null;
  bot: 'activo' | 'pausado' | 'baja'; pausa_motivo: string | null; reanuda_at: string | null; demo: string | null; origen: string | null;
  ultimo: string | null; ultimo_dir: 'in' | 'out' | null; ultimo_at: string; lead_id: number | null;
};
type Mensaje = { id: number; direction: 'in' | 'out'; sent_by: string | null; message: string | null; media_type: string | null; created_at: string };

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ORIGENES: Record<string, string> = { google_ads: 'Google Ads', pagina: 'La página (pymeatenta.vercel.app)' };
const MOTIVO: Record<string, string> = { vendedor: 'respondiste vos', derivado: 'pidió una persona', spam: 'spam / fuera de tema', baja: 'pidió no recibir más mensajes' };
const QUIEN: Record<string, string> = { bot: 'Bot', vendedor: 'Vos', agente: 'Vos', cobranza: 'Aviso de cobro', sistema: 'Sistema' };
const telLegible = (t: string) => (t.startsWith('549') && t.length === 13 ? `${t.slice(3, 5)} ${t.slice(5, 9)}-${t.slice(9)}` : `+${t}`);

export default function BotCasa() {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Datos['config'] | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(() => {
    sa.get('/bot').then((r) => { setD(r.data); setForm(r.data.config); setError(''); }).catch((e) => setError(errorDe(e)));
  }, []);
  useEffect(cargar, [cargar]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d || !form) return <p className="text-sm text-slate-500">Cargando el bot…</p>;

  const set = <K extends keyof Datos['config']>(k: K, v: Datos['config'][K]) => setForm({ ...form, [k]: v });
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setGuardando(true);
    try {
      await sa.put('/bot/config', {
        aviso_whatsapp: form.aviso_whatsapp || '', reanudar_horas: Number(form.reanudar_horas),
        horario: form.horario, entrenamiento: form.entrenamiento, origenes: form.origenes,
      });
      toast('Guardado: el bot lo usa desde el próximo mensaje');
      cargar();
    } catch (err) { toast(errorDe(err), 'error'); } finally { setGuardando(false); }
  };

  const c = d.conexion;
  const conectado = c.estado === 'conectado';
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Bot de WhatsApp de PymeAtenta</h1>
        <p className="text-sm text-slate-500">Un solo número para la página, Google Ads, los avisos de cobro y el soporte. Si escribe un cliente (su WhatsApp está en la ficha de facturación) lo atiende como cliente; si no, como prospecto.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card titulo="Conexión">
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2">
              <span className={`inline-block h-3 w-3 rounded-full ${conectado ? 'bg-emerald-500' : c.alcanzable === false ? 'bg-red-500' : 'bg-amber-400'}`} />
              <span className="font-medium text-slate-800">
                {conectado ? `Conectado${c.telefono ? ` (${telLegible(c.telefono)})` : ''}` : c.alcanzable === false ? 'El servicio del bot no responde' : `Sin conectar${c.estado ? ` (${c.estado.replace('_', ' ')})` : ''}`}
              </span>
            </p>
            {c.desde && <p className="text-slate-500">Desde {fecha(c.desde)}. Solo responde mensajes nuevos: los chats viejos no se tocan.</p>}
            {!d.bot_configurado && <Aviso tipo="error">Falta configurar el servicio del bot en el backend (PYMEATENTA_BOT_URL y PYMEATENTA_BOT_SECRET).</Aviso>}
            {!d.modulo && <Aviso tipo="error">El tenant {d.tenant.slug} no tiene el módulo "Bot de WhatsApp" activo.</Aviso>}
            {!d.tiene_key && <Aviso tipo="error">Falta la key del bot: conectalo una vez desde la pestaña WhatsApp del tenant.</Aviso>}
            <p className="text-slate-600">Avisos de cobro por este número: <b>{d.cobranzas_whatsapp ? 'activados' : 'apagados (COBRANZAS_WHATSAPP)'}</b></p>
            <Button variante="secundario" type="button" onClick={() => ir(`/t/${d.tenant.id}/whatsapp`)}>{conectado ? 'Ver la conexión' : 'Conectar (QR)'}</Button>
          </div>
        </Card>

        <Card titulo="Avisos para vos">
          <div className="space-y-2 text-sm">
            <p className="text-slate-600">Leads calientes, pedidos de una persona, soporte y reclamos llegan a: <b>{d.avisos.destino}</b>, y a Avisos del panel.</p>
            <p className="text-slate-500">{d.avisos.abierto ? 'Ahora es horario de atención: se mandan en el momento.' : 'Fuera del horario: se guardan y salen cuando abre.'}{d.avisos.en_cola ? ` En espera: ${d.avisos.en_cola}.` : ''}</p>
            <BotonAvisoPrueba />
          </div>
        </Card>
      </div>

      <form onSubmit={guardar} className="space-y-4">
        <Card titulo="Ajustes">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="WhatsApp para avisos" ayuda="Con código de país y área, ej. 5491155555555. Vacío: van al chat “Mensajes para mí” del número del bot.">
              <Input inputMode="tel" value={form.aviso_whatsapp || ''} onChange={(e) => set('aviso_whatsapp', e.target.value)} placeholder="Mensajes para mí" />
            </Field>
            <Field label="El bot vuelve solo a un chat pausado después de (horas)" ayuda="Si nadie le respondió a mano en ese tiempo. 0 = nunca (solo desde acá).">
              <Input type="number" min={0} max={720} value={form.reanudar_horas} onChange={(e) => set('reanudar_horas', Number(e.target.value))} />
            </Field>
            <Field label="Días de atención" grupo ayuda="Fuera de horario el bot igual responde; lo que necesita de vos espera al próximo día hábil.">
              <div className="flex flex-wrap gap-1.5">
                {DIAS.map((n, i) => {
                  const on = form.horario.dias.includes(i);
                  return (
                    <button key={n} type="button" aria-pressed={on}
                      onClick={() => set('horario', { ...form.horario, dias: on ? form.horario.dias.filter((x) => x !== i) : [...form.horario.dias, i].sort() })}
                      className={`rounded-lg border px-3 py-1.5 text-sm ${on ? 'border-acento bg-acento text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{n}</button>
                  );
                })}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Desde"><Input type="time" value={form.horario.desde} onChange={(e) => set('horario', { ...form.horario, desde: e.target.value })} /></Field>
              <Field label="Hasta"><Input type="time" value={form.horario.hasta} onChange={(e) => set('horario', { ...form.horario, hasta: e.target.value })} /></Field>
            </div>
          </div>
        </Card>

        <Card titulo="Entrenamiento">
          <p className="mb-3 text-sm text-slate-500">Es todo lo que el bot sabe. No inventa precios ni plazos: si algo no está acá, deriva a una persona.</p>
          <div className="space-y-4">
            {Object.entries(d.secciones).map(([k, titulo]) => (
              <Field key={k} label={titulo}>
                <Textarea rows={k === 'tono' ? 2 : 7} value={form.entrenamiento[k] || ''} maxLength={6000}
                  onChange={(e) => set('entrenamiento', { ...form.entrenamiento, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
        </Card>

        <Card titulo="De dónde viene el prospecto">
          <p className="mb-3 text-sm text-slate-500">Si el primer mensaje contiene una de estas frases, el lead se carga con ese origen. Una frase por línea. Si no coincide, queda como “WhatsApp directo”.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(ORIGENES).map(([k, titulo]) => (
              <Field key={k} label={titulo}>
                <Textarea rows={5} value={(form.origenes[k] || []).join('\n')}
                  onChange={(e) => set('origenes', { ...form.origenes, [k]: e.target.value.split('\n') })} />
              </Field>
            ))}
          </div>
        </Card>

        <div className="sticky bottom-3 z-10 flex justify-end">
          <Button type="submit" disabled={guardando} className="shadow-lg">{guardando ? 'Guardando…' : 'Guardar cambios'}</Button>
        </div>
      </form>

      <Probar />
      <Charlas />
    </div>
  );
}

function BotonAvisoPrueba() {
  const [enviando, setEnviando] = useState(false);
  return (
    <Button variante="secundario" type="button" disabled={enviando} onClick={async () => {
      setEnviando(true);
      try { const r = await sa.post('/bot/aviso-prueba'); toast(`Aviso de prueba enviado a ${r.data.destino}`); } catch (e) { toast(errorDe(e), 'error'); } finally { setEnviando(false); }
    }}>{enviando ? 'Mandando…' : 'Mandar aviso de prueba'}</Button>
  );
}

function Probar() {
  const [texto, setTexto] = useState('');
  const [propio, setPropio] = useState(false);
  const [charla, setCharla] = useState<{ de: 'yo' | 'bot'; texto: string }[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [borrar, setBorrar] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    setCharla((c) => [...c, { de: 'yo', texto: t }]);
    setTexto('');
    try {
      const r = await sa.post('/bot/probar', { texto: t, propio });
      const resp: string[] = r.data.respuestas || [];
      const acc = r.data.resultado?.accion;
      setCharla((c) => [...c, ...(resp.length ? resp.map((x) => ({ de: 'bot' as const, texto: x })) : [{ de: 'bot' as const, texto: `(no responde${acc ? `: ${acc}` : ''})` }])]);
    } catch (err) { toast(errorDe(err), 'error'); } finally { setEnviando(false); }
  };

  return (
    <Card titulo="Probar el bot" accion={<Button variante="fantasma" type="button" onClick={() => setBorrar(true)}>Borrar pruebas</Button>}>
      <p className="mb-3 text-sm text-slate-500">Escribe como un prospecto nuevo con un teléfono de prueba: no sale por WhatsApp, no te llegan avisos reales y el lead queda como “[Prueba]”.</p>
      <div className="mb-3 max-h-80 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3" aria-live="polite">
        {!charla.length && <p className="text-sm text-slate-400">Probá con “Hola, tengo una inmobiliaria y quiero un bot”.</p>}
        {charla.map((m, i) => (
          <p key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${m.de === 'yo' ? 'ml-auto bg-emerald-100 text-slate-900' : 'bg-white text-slate-800 shadow-sm'}`}>{m.texto}</p>
        ))}
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-2 sm:flex-row">
        <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribí un mensaje…" aria-label="Mensaje de prueba" />
        <Button type="submit" disabled={enviando || !texto.trim()}>{enviando ? 'Esperando…' : 'Enviar'}</Button>
      </form>
      <label className="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <input type="checkbox" checked={propio} onChange={(e) => setPropio(e.target.checked)} />
        Como si respondiera yo a mano (el bot se pausa en ese chat)
      </label>
      <Confirmar abierto={borrar} titulo="Borrar las pruebas" confirmarTexto="Borrar" peligro
        texto="Se borran los chats, leads, tareas y avisos de los teléfonos de prueba (549110000…). Lo real no se toca."
        onCancelar={() => setBorrar(false)}
        onConfirmar={async () => {
          setBorrar(false);
          try { const r = await sa.delete('/bot/pruebas'); setCharla([]); toast(`Borrado: ${r.data.chats} chat(s), ${r.data.leads} lead(s), ${r.data.avisos} aviso(s)`); } catch (e) { toast(errorDe(e), 'error'); }
        }} />
    </Card>
  );
}

function Charlas() {
  const [lista, setLista] = useState<Charla[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => {
    sa.get('/bot/charlas').then((r) => { setLista(r.data.charlas); setError(''); }).catch((e) => setError(errorDe(e)));
  }, []);
  useEffect(cargar, [cargar]);

  const cambiar = async (c: Charla, activo: boolean) => {
    try { await sa.post(`/bot/charlas/${c.telefono}/bot`, { activo }); toast(activo ? 'El bot vuelve a atender ese chat' : 'Bot pausado en ese chat'); cargar(); } catch (e) { toast(errorDe(e), 'error'); }
  };

  return (
    <Card titulo="Chats" accion={<Button variante="fantasma" type="button" onClick={cargar}>Actualizar</Button>}>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!lista && !error && <p className="text-sm text-slate-500">Cargando…</p>}
      {lista && !lista.length && <p className="text-sm text-slate-500">Todavía no escribió nadie.</p>}
      <ul className="divide-y divide-slate-100">
        {lista?.map((c) => (
          <li key={c.telefono} className="py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setAbierta(abierta === c.telefono ? null : c.telefono)} aria-expanded={abierta === c.telefono}>
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-slate-800">{c.nombre || telLegible(c.telefono)}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${c.modo === 'cliente' ? 'bg-sky-100 text-sky-800' : 'bg-violet-100 text-violet-800'}`}>{c.modo === 'cliente' ? `Cliente${c.cuentas ? `: ${c.cuentas.join(', ')}` : ''}` : 'Prospecto'}</span>
                  {c.prueba && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">prueba</span>}
                  {c.demo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">demo {c.demo}</span>}
                  {c.origen && <span className="text-xs text-slate-500">· {c.origen.replace('_', ' ')}</span>}
                </span>
                {c.ultimo && <span className="mt-0.5 block truncate text-sm text-slate-500">{c.ultimo_dir === 'out' ? '↪ ' : ''}{c.ultimo}</span>}
                <span className="block text-xs text-slate-400">{fecha(c.ultimo_at)}</span>
              </button>
              <div className="flex flex-col items-end gap-1 text-right">
                <span className={`text-xs font-medium ${c.bot === 'activo' ? 'text-emerald-700' : c.bot === 'baja' ? 'text-slate-500' : 'text-amber-700'}`}>
                  {c.bot === 'activo' ? 'Bot activo' : c.bot === 'baja' ? 'No quiere mensajes' : `Bot pausado${c.pausa_motivo ? ` (${MOTIVO[c.pausa_motivo] || c.pausa_motivo})` : ''}`}
                </span>
                {c.reanuda_at && <span className="text-xs text-slate-500">vuelve solo {fecha(c.reanuda_at)}</span>}
                {c.bot === 'pausado' && <Button variante="secundario" type="button" className="!px-3 !py-1.5" onClick={() => cambiar(c, true)}>Reactivar bot</Button>}
                {c.bot === 'activo' && <Button variante="fantasma" type="button" className="!px-3 !py-1.5" onClick={() => cambiar(c, false)}>Pausar</Button>}
              </div>
            </div>
            {abierta === c.telefono && <Mensajes telefono={c.telefono} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Mensajes({ telefono }: { telefono: string }) {
  const [m, setM] = useState<Mensaje[] | null>(null);
  useEffect(() => { sa.get(`/bot/charlas/${telefono}`).then((r) => setM(r.data.mensajes)).catch((e) => toast(errorDe(e), 'error')); }, [telefono]);
  if (!m) return <p className="mt-2 text-sm text-slate-500">Cargando mensajes…</p>;
  return (
    <div className="mt-2 max-h-96 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">
      {m.map((x) => (
        <div key={x.id} className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${x.direction === 'in' ? 'bg-white text-slate-800 shadow-sm' : 'ml-auto bg-emerald-100 text-slate-900'}`}>
          <p className="whitespace-pre-wrap">{x.message || (x.media_type ? `[${x.media_type}]` : '')}</p>
          <p className="mt-1 text-[11px] text-slate-500">{x.direction === 'out' ? `${QUIEN[x.sent_by || 'bot'] || x.sent_by} · ` : ''}{fecha(x.created_at)}</p>
        </div>
      ))}
    </div>
  );
}
