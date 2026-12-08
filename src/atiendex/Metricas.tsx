/** Métricas del negocio: turnos del bot, fuera de horario, ausencias (y las evitadas por el recordatorio), ocupación e ingresos. */
import { useCallback, useEffect, useState } from 'react';
import { agenda, type Metricas as M, type Resumen } from './api';
import { fechaCorta, plata, sumarDias } from './formato';
import { Cargando, Pestanias, Tarjeta } from './ui';
import { mensajeDeError } from '../ui/avisos';

type Periodo = '7' | '30' | 'mes' | 'mes_ant' | 'prox';

function rango(p: Periodo, hoy: string): [string, string] {
  const manana = sumarDias(hoy, 1);
  if (p === '7') return [sumarDias(hoy, -6), manana];
  if (p === '30') return [sumarDias(hoy, -29), manana];
  if (p === 'prox') return [hoy, sumarDias(hoy, 14)];
  const primero = `${hoy.slice(0, 8)}01`;
  if (p === 'mes') return [primero, manana];
  const ant = sumarDias(primero, -1);
  return [`${ant.slice(0, 8)}01`, primero];
}

function Dato({ titulo, valor, detalle, destacado = false }: { titulo: string; valor: string; detalle?: string; destacado?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${destacado ? 'border-atx-rojo/60 bg-atx-rojo/10' : 'border-atx-borde bg-atx-panel'}`}>
      <p className="text-sm text-atx-suave">{titulo}</p>
      <p className="atx-mono mt-1 text-2xl font-bold">{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-atx-suave">{detalle}</p>}
    </div>
  );
}

export default function Metricas({ res }: { res: Resumen }) {
  const [periodo, setPeriodo] = useState<Periodo>('30');
  const [m, setM] = useState<M | null>(null);
  const [error, setError] = useState('');
  const [desde, hasta] = rango(periodo, res.hoy);
  const cargar = useCallback(async () => {
    setM(null);
    try { setM((await agenda.metricas(desde, hasta)).metricas); setError(''); } catch (e) { setError(mensajeDeError(e, 'No se pudieron calcular las métricas')); }
  }, [desde, hasta]);
  useEffect(() => { cargar(); }, [cargar]);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Pestanias valor={periodo} onChange={setPeriodo} opciones={[{ v: '7', t: '7 días' }, { v: '30', t: '30 días' }, { v: 'mes', t: 'Este mes' }, { v: 'mes_ant', t: 'Mes anterior' }, { v: 'prox', t: 'Próximos 14 días' }]} />
        <p className="atx-mono text-xs text-atx-suave">{fechaCorta(desde)} → {fechaCorta(sumarDias(hasta, -1))}</p>
      </div>
      {error && <p className="rounded-xl border border-atx-rojo/50 bg-atx-rojo/10 px-3 py-2 text-sm">{error}</p>}
      {!m && !error && <Cargando texto="Calculando…" />}
      {m && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Dato titulo="Turnos" valor={String(m.turnos)} detalle={`${m.cancelados} cancelados`} />
            <Dato titulo="Dados por el bot" valor={String(m.turnos_bot)} detalle={`${pct(m.turnos_bot, m.turnos)} del total`} destacado />
            <Dato titulo="Fuera de horario" valor={String(m.fuera_horario)} detalle="Turnos que el bot dio con el local cerrado" destacado />
            <Dato titulo="Ingresos estimados" valor={plata(m.ingresos_estimados)} detalle={`${plata(m.ingresos_atendidos)} atendidos + ${plata(m.ingresos_confirmados)} confirmados`} />
            <Dato titulo="No vinieron" valor={String(m.no_vino)} detalle={m.tasa_ausencia === null ? 'Sin turnos pasados' : `${m.tasa_ausencia}% de los que tenían que venir`} />
            <Dato titulo="Ausencias evitadas" valor={String(m.ausencias_evitadas)} detalle="Avisaron que no venían al recibir el recordatorio (el lugar se pudo volver a dar)" destacado />
            <Dato titulo="Confirmaron por recordatorio" valor={String(m.confirmados_por_recordatorio)} detalle={`de ${m.con_recordatorio} recordatorios enviados`} />
            <Dato titulo="Señas cobradas" valor={plata(m.senas_cobradas)} />
          </div>
          <Tarjeta titulo="Ocupación por profesional">
            {!m.ocupacion.length ? <p className="text-sm text-atx-suave">Sin profesionales.</p> : (
              <ul className="space-y-3">
                {m.ocupacion.map((o) => (
                  <li key={o.profesional_id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 font-medium"><span className="h-2.5 w-2.5 rounded-full" style={{ background: o.color || '#E63946' }} />{o.profesional}</span>
                      <span className="atx-mono text-atx-suave">{o.ocupacion === null ? 'sin horario' : `${o.ocupacion}%`} · {o.turnos} turnos</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-atx-panel2" role="progressbar" aria-valuenow={o.ocupacion ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={`Ocupación de ${o.profesional}`}>
                      <div className="h-full rounded-full bg-atx-rojo" style={{ width: `${o.ocupacion ?? 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-atx-suave">Ocupación = tiempo con turnos / tiempo de agenda abierta (sin feriados, vacaciones ni bloqueos). Los turnos de prueba no cuentan.</p>
          </Tarjeta>
        </>
      )}
    </div>
  );
}
