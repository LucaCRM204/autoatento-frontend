/**
 * WhatsApp del bot de Alluma CRM para un tenant: estado, QR para escanear,
 * Conectar / Desconectar y la key whatsapp-bot (se genera sola al conectar).
 * El QR se renueva cada ~20 s: mientras se espera, se consulta cada 3 s.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Button, Card, Aviso, Confirmar } from './ui';
import { fecha, toast } from './formato';
import { LinkCopiable } from '../components/LinkCopiable';

type EstadoWA = { alcanzable: boolean; estado: string; telefono: string | null; qr: string | null; registrado?: boolean; desde?: string | null; error?: string };
type Datos = { configurado: boolean; bot_propio: boolean; tiene_key: boolean; estado: EstadoWA | null; ultimo: { estado: string; telefono: string | null; desde: string } | null };

const ETIQUETA: Record<string, { texto: string; color: string }> = {
  conectado: { texto: 'Conectado', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  esperando_qr: { texto: 'Esperando que escaneen el QR', color: 'text-amber-800 bg-amber-50 border-amber-200' },
  conectando: { texto: 'Conectando…', color: 'text-sky-800 bg-sky-50 border-sky-200' },
  desconectado: { texto: 'Desconectado', color: 'text-slate-700 bg-slate-50 border-slate-200' },
  sin_respuesta: { texto: 'El bot no responde', color: 'text-red-700 bg-red-50 border-red-200' },
};

const telefonoLindo = (t: string | null) => (t ? `+${t}` : '');

export default function ConectarWhatsApp({ t, onCambio }: { t: Tenant; onCambio: (t: Tenant) => void }) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await sa.get(`/tenants/${t.id}/whatsapp`);
      setD(r.data);
      setError('');
    } catch (e) {
      setError(errorDe(e));
    }
  }, [t.id]);

  useEffect(() => { cargar(); }, [cargar]);
  const estado = d?.estado?.estado || 'desconectado';
  const esperando = estado === 'esperando_qr' || estado === 'conectando';
  useEffect(() => {
    if (!esperando) return;
    const i = setInterval(cargar, 3000);
    return () => clearInterval(i);
  }, [esperando, cargar]);

  const conectar = async () => {
    setOcupado(true);
    try {
      const r = await sa.post(`/tenants/${t.id}/whatsapp/conectar`);
      if (r.data.key_nueva) toast('Se generó la key whatsapp-bot del tenant');
      await cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setOcupado(false);
    }
  };

  const desconectar = async () => {
    setConfirmar(false);
    setOcupado(true);
    try {
      await sa.post(`/tenants/${t.id}/whatsapp/desconectar`);
      toast('WhatsApp desconectado');
      await cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setOcupado(false);
    }
  };

  const generarKey = async () => {
    setOcupado(true);
    try {
      const r = await sa.post(`/tenants/${t.id}/whatsapp/key`);
      onCambio(r.data.tenant);
      toast(r.data.creada ? 'Key whatsapp-bot generada' : 'El tenant ya tenía la key whatsapp-bot');
      await cargar();
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setOcupado(false);
    }
  };

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  if (d.bot_propio) {
    return <Aviso>Este tenant usa su propio bot (wa_bot_url en Configuración). El WhatsApp se conecta desde ese bot, no desde acá.</Aviso>;
  }
  if (!d.configurado) {
    return <Aviso tipo="error">Falta configurar el bot de Alluma CRM en el backend (variables PYMEATENTA_BOT_URL y PYMEATENTA_BOT_SECRET).</Aviso>;
  }
  const e = d.estado;
  const et = ETIQUETA[e?.alcanzable === false ? 'sin_respuesta' : estado] || ETIQUETA.desconectado;
  const activo = t.estado === 'activo';

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card titulo="WhatsApp del bot" accion={<span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${et.color}`}>{et.texto}</span>}>
        <div className="space-y-3">
          {estado === 'conectado' && (
            <Aviso tipo="ok">Conectado al número {telefonoLindo(e?.telefono || null)}{e?.desde ? ` desde ${fecha(e.desde)}` : ''}. El bot ya está respondiendo.</Aviso>
          )}
          {estado === 'esperando_qr' && e?.qr && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-slate-200 bg-white p-4">
              <img src={e.qr} alt="Código QR para vincular WhatsApp" width={260} height={260} className="h-[260px] w-[260px]" />
              <p className="text-center text-sm text-slate-600">
                En el teléfono del negocio: WhatsApp → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b> y escaneá este código.
                Se renueva solo cada 20 segundos.
              </p>
            </div>
          )}
          {estado === 'conectando' && <p className="text-sm text-slate-600">Abriendo la sesión de WhatsApp…</p>}
          {estado === 'desconectado' && e?.alcanzable !== false && (
            <p className="text-sm text-slate-600">
              Tocá <b>Conectar</b>, aparece un QR y lo escanea el cliente desde el WhatsApp de su negocio (Dispositivos vinculados).
              La sesión queda guardada: si el bot se reinicia, se reconecta solo.
            </p>
          )}
          {e?.alcanzable === false && <Aviso tipo="error">El bot no responde ({e.error}). Revisá el servicio pymeatenta-bot en Railway.</Aviso>}
          {!activo && <Aviso>El tenant no está activo: no se puede conectar.</Aviso>}
          <div className="flex flex-wrap gap-2">
            {estado !== 'conectado' && !esperando && (
              <Button disabled={ocupado || !activo || e?.alcanzable === false} onClick={conectar}>Conectar</Button>
            )}
            {esperando && <Button variante="secundario" disabled={ocupado} onClick={cargar}>Actualizar</Button>}
            {(estado === 'conectado' || esperando) && (
              <Button variante="peligro" disabled={ocupado} onClick={() => setConfirmar(true)}>Desconectar</Button>
            )}
          </div>
        </div>
      </Card>
      <Card titulo="Cómo funciona">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>Un solo número por cliente: el de su negocio. El bot responde los mensajes que entran (nunca escribe en frío).</li>
          <li>Responde con IA usando el <b>Entrenamiento del bot</b> que carga el dueño en su CRM (Configuración → Entrenamiento del bot).</li>
          <li>Carga el lead, lo califica y lo deriva a un vendedor cuando hace falta. Si un vendedor contesta, el bot se calla en ese chat.</li>
          <li>Si se desconecta, al dueño le llega un aviso en el CRM y a vos en Avisos.</li>
        </ul>
        <div className="mt-4 border-t border-slate-100 pt-3 text-sm">
          <p className="text-slate-600">
            Key <code>whatsapp-bot</code>: {d.tiene_key ? <span className="font-medium text-emerald-700">generada</span> : <span className="text-slate-500">todavía no (se genera sola al conectar)</span>}
          </p>
          {!d.tiene_key && <Button variante="secundario" className="mt-2" disabled={ocupado} onClick={generarKey}>Generar key</Button>}
          {d.ultimo && <p className="mt-2 text-xs text-slate-500">Último estado informado por el bot: {d.ultimo.estado}{d.ultimo.desde ? ` (${fecha(d.ultimo.desde)})` : ''}</p>}
        </div>
      </Card>
      {activo && <LinkVinculo t={t} />}
      <Confirmar abierto={confirmar} titulo="Desconectar WhatsApp"
        texto="El bot deja de responder y se cierra la sesión en el teléfono del cliente. Para volver a conectarlo hay que escanear el QR de nuevo."
        confirmarTexto="Desconectar" peligro onConfirmar={desconectar} onCancelar={() => setConfirmar(false)} />
    </div>
  );
}

/**
 * Link de vinculación: el cliente lo abre en una computadora y escanea el QR él mismo con el WhatsApp
 * del negocio. Sirve una sola vez (al conectarse) y vence en 1 hora; uno nuevo anula el anterior.
 * No da acceso al CRM ni puede desconectar.
 */
function LinkVinculo({ t }: { t: Tenant }) {
  const [link, setLink] = useState('');
  const [tel, setTel] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  const generar = async (conTelefono: boolean) => {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await sa.post(`/tenants/${t.id}/whatsapp/vinculo`, conTelefono ? { telefono: tel } : {});
      setLink(r.data.link);
      if (r.data.envio) {
        setMsg(r.data.envio.enviado
          ? { tipo: 'ok', texto: r.data.envio.simulado ? 'Teléfono de prueba: no se mandó nada (simulado).' : `Enviado por WhatsApp al +${r.data.envio.telefono} desde el número de la plataforma.` }
          : { tipo: 'error', texto: `${r.data.envio.error}. Copiá el link de abajo y mandalo a mano.` });
      }
    } catch (e) {
      setMsg({ tipo: 'error', texto: errorDe(e) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card titulo="Link para que el cliente vincule su WhatsApp" className="lg:col-span-2">
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          Mandale este link al cliente: lo abre en una computadora (u otro teléfono), ve el QR y lo escanea con el WhatsApp de su negocio.
          Sirve <b>una sola vez</b> y vence en <b>1 hora</b>. Solo sirve para conectar ese número: no da acceso al CRM ni puede desconectar.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="Celular del cliente (ej. 11 2345 6789)"
            className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
          <Button disabled={ocupado || !tel.trim()} onClick={() => generar(true)}>Mandar por WhatsApp</Button>
          <Button variante="secundario" disabled={ocupado} onClick={() => generar(false)}>Generar link para copiar</Button>
        </div>
        {msg && <Aviso tipo={msg.tipo === 'ok' ? 'ok' : 'error'}>{msg.texto}</Aviso>}
        {link && <LinkCopiable link={link} ayuda="Cada link nuevo anula el anterior." />}
      </div>
    </Card>
  );
}
