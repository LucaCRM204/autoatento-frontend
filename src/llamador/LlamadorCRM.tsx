/**
 * Llamadas con IA dentro del CRM (módulo "llamador"): campañas de llamadas con IA para recuperar leads
 * fríos, simulador (texto y voz, sin discar) y cumplimiento legal (Registro No Llame, "no llamar más",
 * horarios, registro de llamadas).
 */
import { useCallback, useEffect, useState } from 'react';
import { llamador, type Resumen, usd } from './api';
import { Aviso, Boton, Dato } from './ui';
import { mensajeDeError } from '../ui/avisos';
import Campanias from './Campanias';
import CampaniaDetalle from './CampaniaDetalle';
import Simulador from './Simulador';
import Cumplimiento from './Cumplimiento';

type P = 'campanias' | 'simulador' | 'cumplimiento';

export default function LlamadorCRM() {
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [p, setP] = useState<P>('campanias');
  const [abierta, setAbierta] = useState<number | null>(null);
  const cargar = useCallback(async () => {
    try { setRes(await llamador.resumen()); setError(''); } catch (e) { setError(mensajeDeError(e, 'No se pudieron cargar las Llamadas con IA')); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const pestanias: Array<{ v: P; t: string }> = [{ v: 'campanias', t: 'Campañas' }, { v: 'simulador', t: 'Simulador' }, { v: 'cumplimiento', t: 'Cumplimiento y registro' }];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Llamadas con IA</h2>
          <p className="text-sm text-gray-500">Llamadas con IA para recuperar leads fríos: el resultado queda en el CRM.</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
          {pestanias.map((x) => (
            <button key={x.v} type="button" onClick={() => { setP(x.v); setAbierta(null); }}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${p === x.v ? 'bg-white text-gray-900 shadow' : 'text-gray-600 hover:text-gray-900'}`}>{x.t}</button>
          ))}
        </div>
      </div>
      {error && <div className="space-y-2"><Aviso tipo="error">{error}</Aviso><Boton variante="secundario" onClick={cargar}>Reintentar</Boton></div>}
      {!res && !error && <p className="text-sm text-gray-500">Cargando…</p>}
      {res && (
        <>
          {!res.proveedor.configurado && <Aviso tipo="alerta">Las llamadas reales todavía no están habilitadas para tu cuenta (lo configura el administrador de Alluma CRM). Mientras tanto podés armar campañas y probar el agente en el Simulador.</Aviso>}
          {res.cuenta.modo_prueba && res.proveedor.configurado && <Aviso>Modo prueba: por ahora solo se llama a los números de prueba ({res.cuenta.numeros_prueba.map((n) => n.formato).join(', ') || 'ninguno cargado'}).</Aviso>}
          {!res.cumplimiento.registro.vigente && <Aviso tipo="alerta">{res.cumplimiento.registro.motivo}. Sin eso ninguna campaña arranca (Ley 26.951). <button type="button" className="underline" onClick={() => setP('cumplimiento')}>Subirlo</button></Aviso>}
          {res.gasto_mes.tope_alcanzado && <Aviso tipo="error">Se llegó al tope de gasto del mes: las campañas quedaron pausadas. Hablá con el administrador de Alluma CRM para ampliarlo.</Aviso>}
          {p === 'campanias' && !abierta && (
            <>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
                <Dato t="Llamados" v={res.metricas.llamadas} />
                <Dato t="Atendidos" v={res.metricas.atendidas} />
                <Dato t="Interesados" v={res.metricas.interesados} />
                <Dato t="Agendados" v={res.metricas.agendados} />
                <Dato t="Minutos" v={res.metricas.minutos} sub={`este mes: ${res.gasto_mes.minutos}`} />
                <Dato t="Costo por lead recuperado" v={usd(res.metricas.costo_por_recuperado_usd)} sub={`total ${usd(res.metricas.costo_usd)}`} />
              </div>
              <Campanias res={res} onAbrir={setAbierta} onCambio={cargar} />
            </>
          )}
          {p === 'campanias' && abierta && <CampaniaDetalle id={abierta} res={res} onVolver={() => { setAbierta(null); cargar(); }} />}
          {p === 'simulador' && <Simulador res={res} />}
          {p === 'cumplimiento' && <Cumplimiento res={res} onCambio={cargar} />}
        </>
      )}
    </div>
  );
}
