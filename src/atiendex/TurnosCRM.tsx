/**
 * "Turnos" dentro del CRM: para las cuentas que tienen CRM y también Atiendex (módulo agenda).
 * Las mismas pantallas de Atiendex con el tema claro del CRM.
 */
import { useCallback, useEffect, useState } from 'react';
import { agenda, type Resumen } from './api';
import { Boton, Cargando, Pestanias } from './ui';
import { mensajeDeError } from '../ui/avisos';
import Agenda from './Agenda';
import Clientes from './Clientes';
import Metricas from './Metricas';
import Configuracion from './Configuracion';
import Recepcionista from './Recepcionista';
import { leerVueltaOAuth } from './oauth';
import { useDiaAlDia } from './useDiaAlDia';

type P = 'agenda' | 'clientes' | 'metricas' | 'recepcionista' | 'configuracion';

export default function TurnosCRM() {
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  // Vuelta de Mercado Pago / Google: abre Configuración en la pestaña de la conexión
  const [vuelta] = useState(leerVueltaOAuth);
  const [p, setP] = useState<P>(vuelta ? 'configuracion' : 'agenda');
  const cargar = useCallback(async () => {
    try { setRes(await agenda.resumen()); setError(''); } catch (e) { setError(mensajeDeError(e, 'No se pudo cargar la agenda')); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  useDiaAlDia(res, cargar);
  const opciones: Array<{ v: P; t: string }> = [{ v: 'agenda', t: 'Agenda' }, { v: 'clientes', t: 'Clientes' }, { v: 'metricas', t: 'Métricas' }, { v: 'recepcionista', t: 'Recepcionista' }];
  if (res?.gestor) opciones.push({ v: 'configuracion', t: 'Configuración' });
  return (
    <div className="atx atx-claro space-y-4 rounded-2xl p-3 sm:p-4">
      <Pestanias valor={p} onChange={setP} opciones={opciones} />
      {error && <div className="space-y-2"><p>{error}</p><Boton onClick={cargar}>Reintentar</Boton></div>}
      {!res && !error && <Cargando />}
      {res && p === 'agenda' && <Agenda res={res} />}
      {res && p === 'clientes' && <Clientes res={res} />}
      {res && p === 'metricas' && <Metricas res={res} />}
      {res && p === 'recepcionista' && <Recepcionista key={JSON.stringify(res.ajustes.bot)} res={res} onCambio={cargar} />}
      {res && p === 'configuracion' && <Configuracion res={res} onCambio={cargar} inicial={vuelta || undefined} />}
    </div>
  );
}
