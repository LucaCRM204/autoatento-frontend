/**
 * CRM → WhatsApp (cuentas con el bot de Alluma CRM). Sin contraseña aparte: entran dueño, admin y gerentes.
 *   - Estado del número, QR para conectar (se renueva solo) y desconectar (dueño o admin, con confirmación).
 *   - Link de vinculación: para que otra persona (ej. quien tiene el teléfono del negocio) escanee el QR
 *     sin entrar al CRM. Un solo uso, vence en 1 hora.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';
import { LinkCopiable } from './LinkCopiable';

type Datos = {
  disponible: boolean; bot_propio: boolean; estado: string | null; telefono: string | null; qr: string | null;
  registrado: boolean; desde: string | null; puede_desconectar: boolean;
};

const ETIQUETA: Record<string, { texto: string; color: string }> = {
  conectado: { texto: 'Conectado', color: 'text-green-700 bg-green-50 border-green-200' },
  esperando_qr: { texto: 'Falta escanear el QR', color: 'text-amber-800 bg-amber-50 border-amber-200' },
  conectando: { texto: 'Conectando…', color: 'text-sky-800 bg-sky-50 border-sky-200' },
  desconectado: { texto: 'Desconectado', color: 'text-gray-700 bg-gray-50 border-gray-200' },
  cerrada: { texto: 'Desvinculado', color: 'text-gray-700 bg-gray-50 border-gray-200' },
  sin_respuesta: { texto: 'El bot no responde', color: 'text-red-700 bg-red-50 border-red-200' },
};

export default function WhatsAppConexion() {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const { data } = await api.get('/whatsapp-conexion');
      setD(data);
      setError('');
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo consultar el WhatsApp'));
    }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  const estado = d?.estado || 'desconectado';
  const esperando = estado === 'esperando_qr' || estado === 'conectando';
  useEffect(() => {
    if (!esperando) return;
    const i = setInterval(cargar, 3000);
    return () => clearInterval(i);
  }, [esperando, cargar]);

  const conectar = async () => {
    setOcupado(true);
    try {
      await api.post('/whatsapp-conexion/conectar', {}, { timeout: 30000 });
      await cargar();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo pedir el QR'), 'error');
    } finally {
      setOcupado(false);
    }
  };

  const desconectar = async () => {
    const ok = await confirmar({
      titulo: 'Desconectar WhatsApp',
      texto: 'El bot deja de responder y se cierra la sesión en el teléfono. Para volver a conectarlo hay que escanear el QR de nuevo.',
      confirmarTexto: 'Desconectar',
      peligro: true,
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await api.post('/whatsapp-conexion/desconectar', { confirmar: true }, { timeout: 30000 });
      avisar('WhatsApp desconectado', 'ok');
      await cargar();
    } catch (e) {
      avisar(mensajeDeError(e, 'No se pudo desconectar'), 'error');
    } finally {
      setOcupado(false);
    }
  };

  if (error) return <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>;
  if (!d) return <p className="text-sm text-gray-500">Cargando…</p>;
  if (!d.disponible) {
    return <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-700">El WhatsApp de esta cuenta lo administra el administrador de Alluma CRM. Escribinos si necesitás conectarlo o cambiar el número.</div>;
  }
  const et = ETIQUETA[estado] || ETIQUETA.desconectado;

  return (
    <div className="space-y-6">
      <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">WhatsApp</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-800">Número del bot</h3>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${et.color}`}>{et.texto}</span>
          </div>
          {estado === 'conectado' && (
            <p className="text-sm text-green-800">Conectado al número <b>+{d.telefono}</b>{d.desde ? ` desde ${new Date(d.desde).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : ''}. El bot está respondiendo.</p>
          )}
          {estado === 'esperando_qr' && d.qr && (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-gray-200 p-4">
              <img src={d.qr} alt="Código QR para vincular WhatsApp" width={260} height={260} className="h-[260px] w-[260px]" />
              <p className="text-center text-sm text-gray-600">En el teléfono del negocio: WhatsApp → <b>Dispositivos vinculados</b> → <b>Vincular un dispositivo</b> y escaneá este código. Se renueva solo.</p>
            </div>
          )}
          {estado === 'sin_respuesta' && <p className="text-sm text-red-700">El bot de WhatsApp no responde. Avisale al administrador de Alluma CRM.</p>}
          {['desconectado', 'cerrada'].includes(estado) && (
            <p className="text-sm text-gray-600">Tocá <b>Conectar</b>: aparece un QR y lo escaneás con el WhatsApp del negocio. Si no tenés el teléfono a mano, mandale un link de vinculación a quien lo tenga.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!['conectado', 'sin_respuesta'].includes(estado) && !esperando && (
              <button type="button" onClick={conectar} disabled={ocupado} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">Conectar</button>
            )}
            {esperando && <button type="button" onClick={cargar} className="px-4 py-2 rounded-lg border border-gray-300 text-sm hover:bg-gray-50">Actualizar</button>}
            {d.puede_desconectar && (estado === 'conectado' || esperando) && (
              <button type="button" onClick={desconectar} disabled={ocupado} className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-sm hover:bg-red-50 disabled:opacity-50">Desconectar</button>
            )}
          </div>
          <p className="text-xs text-gray-500">Si se desconecta, te avisamos acá en el CRM (campana) y al administrador de Alluma CRM.</p>
        </section>
        <LinkVinculacion />
      </div>
    </div>
  );
}

function LinkVinculacion() {
  const [link, setLink] = useState('');
  const [tel, setTel] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  const generar = async (conTelefono: boolean) => {
    setOcupado(true);
    setMsg(null);
    try {
      const { data } = await api.post('/whatsapp-conexion/vinculo', conTelefono ? { telefono: tel } : {}, { timeout: 40000 });
      setLink(data.link);
      if (data.envio) {
        setMsg(data.envio.enviado
          ? { ok: true, texto: data.envio.simulado ? 'Teléfono de prueba: no se mandó nada (simulado).' : `Enviado por WhatsApp al +${data.envio.telefono}.` }
          : { ok: false, texto: `${data.envio.error}. Copiá el link y mandalo a mano.` });
      }
    } catch (e) {
      setMsg({ ok: false, texto: mensajeDeError(e, 'No se pudo generar el link') });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-3">
      <h3 className="font-semibold text-gray-800">Link de vinculación</h3>
      <p className="text-sm text-gray-600">
        Para que otra persona escanee el QR sin entrar al CRM. Sirve <b>una sola vez</b> y vence en <b>1 hora</b>; cada link nuevo anula el anterior.
        Solo sirve para conectar este número: no da acceso a nada más.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="Celular (ej. 11 2345 6789)"
          className="flex-1 min-w-0 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <button type="button" onClick={() => generar(true)} disabled={ocupado || !tel.trim()} className="px-3 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 disabled:opacity-50">Mandar por WhatsApp</button>
      </div>
      <button type="button" onClick={() => generar(false)} disabled={ocupado} className="px-3 py-2 rounded-lg border border-gray-300 text-sm hover:bg-gray-50 disabled:opacity-50">Generar link para copiar</button>
      {msg && <p className={`text-sm ${msg.ok ? 'text-green-700' : 'text-red-600'}`}>{msg.texto}</p>}
      {link && <LinkCopiable link={link} />}
    </section>
  );
}
