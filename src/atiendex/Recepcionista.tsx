/** El recepcionista: nombre y tono del bot, lo que sabe del negocio, probarlo y conectar el WhatsApp. */
import { useState } from 'react';
import { agenda, type Bot, type Negocio, type Resumen } from './api';
import { Boton, Campo, Interruptor, Tarjeta } from './ui';
import PruebaBot from './PruebaBot';
import WhatsAppConexion from '../components/WhatsAppConexion';
import { avisar, mensajeDeError } from '../ui/avisos';

export default function Recepcionista({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const [bot, setBot] = useState<Bot>(res.ajustes.bot);
  const [neg, setNeg] = useState<Negocio>(res.ajustes.negocio);
  const [guardando, setGuardando] = useState(false);
  const gestor = res.gestor;
  const guardar = async () => {
    setGuardando(true);
    try {
      await agenda.ajustes('bot', { nombre: bot.nombre, tono: bot.tono, activo: bot.activo, saludo: bot.saludo });
      await agenda.ajustes('negocio', {
        direccion: neg.direccion, como_llegar: neg.como_llegar, horario_texto: neg.horario_texto, formas_pago: neg.formas_pago,
        obras_sociales: neg.obras_sociales, telefono: neg.telefono, extra: neg.extra, es_salud: neg.es_salud,
      });
      avisar('Guardado: el bot ya usa estos datos', 'ok');
      onCambio();
    } catch (e) {
      avisar(mensajeDeError(e), 'error');
    } finally {
      setGuardando(false);
    }
  };
  const campo = (k: keyof Negocio, etiqueta: string, ayuda?: string, filas = 2) => (
    <Campo etiqueta={etiqueta} htmlFor={`neg-${k}`} ayuda={ayuda}>
      <textarea id={`neg-${k}`} rows={filas} className="atx-campo" disabled={!gestor} value={String(neg[k] ?? '')} onChange={(e) => setNeg({ ...neg, [k]: e.target.value })} />
    </Campo>
  );

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Tarjeta titulo="Tu recepcionista">
          <div className="space-y-3">
            <Interruptor activo={bot.activo} disabled={!gestor} onChange={(v) => setBot({ ...bot, activo: v })} etiqueta="Bot prendido"
              ayuda="Apagado, no contesta en ninguna charla (los recordatorios igual salen)." />
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Nombre" htmlFor="bot-nombre"><input id="bot-nombre" className="atx-campo" maxLength={40} disabled={!gestor} value={bot.nombre} onChange={(e) => setBot({ ...bot, nombre: e.target.value })} /></Campo>
              <Campo etiqueta="Trato" htmlFor="bot-tono">
                <select id="bot-tono" className="atx-campo" disabled={!gestor} value={bot.tono} onChange={(e) => setBot({ ...bot, tono: e.target.value as Bot['tono'] })}>
                  <option value="vos">De vos (“¿qué día te queda bien?”)</option>
                  <option value="usted">De usted (“¿qué día le queda bien?”)</option>
                </select>
              </Campo>
            </div>
            <Campo etiqueta="Saludo (opcional)" htmlFor="bot-saludo" ayuda="Si lo dejás vacío, saluda con su nombre y el del negocio.">
              <input id="bot-saludo" className="atx-campo" maxLength={300} disabled={!gestor} value={bot.saludo} onChange={(e) => setBot({ ...bot, saludo: e.target.value })} placeholder="¡Hola! Soy Sofía, la recepcionista de…" />
            </Campo>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Lo que el bot sabe del negocio">
          <p className="mb-3 text-sm text-atx-suave">Con esto contesta precios (salen de los servicios), dirección, cómo llegar, horarios y formas de pago. Si le preguntan algo que no está acá, pasa la charla a una persona.</p>
          <div className="space-y-3">
            {campo('direccion', 'Dirección', undefined, 1)}
            {campo('como_llegar', 'Cómo llegar', 'Colectivos, subte, estacionamiento, referencias.')}
            {campo('horario_texto', 'Horarios (texto)', 'Si lo dejás vacío, lo arma con los horarios del equipo.', 1)}
            {campo('formas_pago', 'Formas de pago', undefined, 1)}
            <Interruptor activo={neg.es_salud} disabled={!gestor} onChange={(v) => setNeg({ ...neg, es_salud: v })} etiqueta="Es un negocio de salud"
              ayuda="El bot nunca pide ni guarda datos médicos ni de historia clínica: solo los del turno. Contesta por obras sociales." />
            {neg.es_salud && campo('obras_sociales', 'Obras sociales y prepagas', 'Ej.: OSDE, Swiss Medical, Galeno. Particulares: consultar.', 3)}
            {campo('telefono', 'Teléfono para llamadas (opcional)', undefined, 1)}
            {campo('extra', 'Otras cosas que tiene que saber (opcional)', 'Promos, políticas, preguntas frecuentes. Sin datos de clientes.', 3)}
          </div>
        </Tarjeta>
        {gestor && <div className="flex justify-end"><Boton onClick={guardar} disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</Boton></div>}
      </div>
      <div className="space-y-4">
        <Tarjeta titulo="Probar el bot"><PruebaBot nombreBot={res.ajustes.bot.nombre} /></Tarjeta>
        {gestor ? (
          <Tarjeta titulo="WhatsApp del negocio">
            <div className="atx-hoja p-3"><WhatsAppConexion /></div>
          </Tarjeta>
        ) : (
          <Tarjeta titulo="WhatsApp del negocio"><p className="text-sm text-atx-suave">La conexión del WhatsApp la maneja el dueño o un encargado.</p></Tarjeta>
        )}
      </div>
    </div>
  );
}
