/**
 * Cumplimiento: archivo del Registro Nacional No Llame (Ley 26.951, vence a los 30 días), lista interna
 * "no me llamen más", horario por defecto, retención de grabaciones y registro de todas las llamadas.
 */
import { useEffect, useState } from 'react';
import { llamador, descargar, hoyAR, type Resumen } from './api';
import { Aviso, Boton, Campo, Tarjeta, input } from './ui';
import { avisar, confirmar, mensajeDeError } from '../ui/avisos';

type NoLlamar = Awaited<ReturnType<typeof llamador.noLlamar>>;

export default function Cumplimiento({ res, onCambio }: { res: Resumen; onCambio: () => void }) {
  const reg = res.cumplimiento.registro;
  const [fecha, setFecha] = useState(hoyAR());
  const [subiendo, setSubiendo] = useState(false);
  const [lista, setLista] = useState<NoLlamar | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [retencion, setRetencion] = useState(res.ajustes.retencion_dias);
  const [hor, setHor] = useState(res.ajustes.horario);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const cargarLista = () => llamador.noLlamar().then(setLista).catch((e) => avisar(mensajeDeError(e), 'error'));
  useEffect(() => { cargarLista(); }, []);

  async function subir(f: File | undefined) {
    if (!f) return;
    setSubiendo(true);
    try {
      const r = await llamador.registroNoLlame(await f.text(), fecha, f.name);
      avisar(`Registro No Llame cargado: ${r.registro.numeros} números`, 'ok');
      onCambio();
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setSubiendo(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Tarjeta titulo="Registro Nacional No Llame (Ley 26.951)">
        <div className="space-y-3 text-sm">
          {reg.cargado
            ? <Aviso tipo={reg.vigente ? 'ok' : 'error'}>Archivo descargado el {reg.fecha_descarga} ({reg.numeros} números). {reg.vigente ? `Vence en ${reg.vence_en} días.` : reg.motivo}</Aviso>
            : <Aviso tipo="alerta">{reg.motivo}</Aviso>}
          <p className="text-gray-600">Descargá la lista del Registro Nacional No Llame (nollame.gob.ar, con el usuario de tu empresa) y subila acá. Si el archivo tiene más de {res.cumplimiento.vigencia_dias} días, ninguna campaña arranca. Se filtra al cargar la base y otra vez justo antes de cada llamada.</p>
          <Campo t="Fecha de descarga del archivo"><input type="date" className={input} value={fecha} max={hoyAR()} onChange={(e) => setFecha(e.target.value)} /></Campo>
          <input type="file" accept=".txt,.csv" disabled={subiendo} onChange={(e) => subir(e.target.files?.[0])} />
          {subiendo && <p className="text-gray-500">Cargando el registro (puede tardar unos minutos)…</p>}
        </div>
      </Tarjeta>
      <Tarjeta titulo={`"No me llamen más" (${lista?.total ?? res.cumplimiento.no_llamar})`}>
        <div className="space-y-3 text-sm">
          <p className="text-gray-600">Si alguien lo pide en una llamada, entra acá en el momento y no se lo vuelve a llamar nunca (en ninguna campaña). Lo pedido en una llamada no se puede sacar.</p>
          <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { await llamador.agregarNoLlamar(nuevo); setNuevo(''); cargarLista(); onCambio(); } catch (er) { avisar(mensajeDeError(er), 'error'); } }}>
            <input className={input} value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Teléfono (11 4444-5555)" />
            <Boton type="submit" disabled={!nuevo.trim()}>Agregar</Boton>
          </form>
          <div className="max-h-64 divide-y divide-gray-100 overflow-y-auto">
            {lista?.lista.map((x) => (
              <div key={x.telefono} className="flex items-center justify-between py-1">
                <span>{x.formato} <span className="text-xs text-gray-500">{x.origen === 'llamada' ? '· lo pidió en una llamada' : '· cargado a mano'}</span></span>
                {x.origen !== 'llamada' && <button type="button" className="text-xs text-red-700 hover:underline" onClick={async () => { if (await confirmar(`¿Sacar ${x.formato} de la lista?`)) { try { await llamador.quitarNoLlamar(x.telefono); cargarLista(); } catch (e) { avisar(mensajeDeError(e), 'error'); } } }}>Sacar</button>}
              </div>
            ))}
          </div>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Horario y grabaciones">
        <div className="space-y-3 text-sm">
          <p className="text-gray-600">{res.cumplimiento.horario_legal} Horario por defecto de las campañas nuevas (dentro de ese rango):</p>
          <div className="grid grid-cols-2 gap-2">
            <Campo t="Lunes a viernes desde"><input type="time" className={input} value={hor.semana.desde} onChange={(e) => setHor({ ...hor, semana: { ...hor.semana, desde: e.target.value } })} /></Campo>
            <Campo t="hasta"><input type="time" className={input} value={hor.semana.hasta} onChange={(e) => setHor({ ...hor, semana: { ...hor.semana, hasta: e.target.value } })} /></Campo>
          </div>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!hor.sabado} onChange={(e) => setHor({ ...hor, sabado: e.target.checked ? { desde: '09:00', hasta: '13:00' } : null })} /> Sábados (9 a 13)</label>
          <Campo t="Borrar las grabaciones a los (días)" ayuda="Las grabaciones las escuchan solo el dueño, un admin o un gerente de tu cuenta y el administrador de Alluma CRM."><input type="number" min={1} max={730} className={input} value={retencion} onChange={(e) => setRetencion(Number(e.target.value))} /></Campo>
          <Boton onClick={async () => { try { await llamador.ajustes({ horario: hor, retencion_dias: retencion }); avisar('Guardado', 'ok'); onCambio(); } catch (e) { avisar(mensajeDeError(e), 'error'); } }}>Guardar</Boton>
        </div>
      </Tarjeta>
      <Tarjeta titulo="Registro de llamadas salientes">
        <div className="space-y-3 text-sm">
          <p className="text-gray-600">Todas las llamadas (número, fecha, hora, duración y resultado), por si lo pide la autoridad.</p>
          <div className="grid grid-cols-2 gap-2">
            <Campo t="Desde"><input type="date" className={input} value={desde} onChange={(e) => setDesde(e.target.value)} /></Campo>
            <Campo t="Hasta"><input type="date" className={input} value={hasta} onChange={(e) => setHasta(e.target.value)} /></Campo>
          </div>
          <Boton variante="secundario" onClick={() => descargar('/llamador/registro/exportar', 'registro-llamadas.xlsx', { ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) }).catch((e) => avisar(mensajeDeError(e), 'error'))}>Exportar a Excel</Boton>
        </div>
      </Tarjeta>
    </div>
  );
}
