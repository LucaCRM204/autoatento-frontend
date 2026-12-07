/**
 * Panel → Cobranzas: lo facturado, cobrado y pendiente por mes; morosos con días
 * de atraso; próximos cobros; comprobantes de transferencia por confirmar;
 * ingresos de 12 meses contra el tope de monotributo; IPC; ajustes; Excel.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe } from './api';
import { Button, Card, Field, Input, Select, Aviso } from './ui';
import { toast } from './formato';
import { ir } from './nav';
import { pesos, dmy, ESTADO_COBRANZA, descargar } from './cobranzasUtil';

type Mes = { mes: string; facturado: number; cobrado: number; pendiente: number };
type Moroso = { id: number; slug: string; nombre: string; cobranza_estado: string; dias_atraso: number; deuda: number; mora_pausada: boolean };
type Proximo = { tenant_id: number; nombre: string; fecha: string; total: number; debito: boolean };
type Comprobante = { id: number; cobro_id: number; tenant_id: number; tenant: string; nombre: string; mime: string; total: number; monto_transferencia: number | null; descripcion: string; subido_por: string; created_at: string };
type Mono = { categoria: string; tope: number | null; topes: Record<string, number>; vigencia: string; ingresos_12_meses: number; porcentaje: number | null; alerta: boolean };
type IPC = { id: number; porcentaje: number; aplica_desde: string; estado: string; creado_por: string };
type Transferencia = { titular: string; cuit: string; banco: string; cbu: string; cvu: string; alias: string };
type Datos = {
  meses: Mes[]; morosos: Moroso[]; proximos: Proximo[]; comprobantes: Comprobante[]; monotributo: Mono; ipc: IPC[];
  banderas: Record<string, boolean>; clientes: { id: number; nombre: string; no_facturar: boolean; cobranza_estado: string }[];
  ajustes: { transferencia: Transferencia; bloque_conversaciones: number; bloque_precio: number; bloques_max_mes: number; mora_recargo_pct: number; setup_descuento_pct: number; monotributo_categoria: string; monotributo_topes: Record<string, number>; monotributo_topes_desde: string };
};

const BANDERAS: [string, string][] = [
  ['cobranzas_automaticas', 'Cobros y mora automáticos'], ['mercadopago', 'Mercado Pago'], ['mp_webhook', 'Webhook de Mercado Pago'], ['conciliar_transferencias', 'Conciliar transferencias'],
  ['arca', 'Factura C (ARCA)'], ['arca_produccion', 'ARCA en producción'], ['whatsapp', 'Avisos por WhatsApp'],
];

export default function Cobranzas() {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => { sa.get('/cobranzas').then((r) => { setD(r.data); setError(''); }).catch((e) => setError(errorDe(e))); }, []);
  useEffect(cargar, [cargar]);
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  const mesActual = d.meses[d.meses.length - 1];
  const max = Math.max(1, ...d.meses.map((m) => Math.max(m.facturado, m.cobrado)));
  const m = d.monotributo;

  const confirmar = async (c: Comprobante) => {
    try { await sa.post(`/cobros/${c.cobro_id}/confirmar`, { comprobante_id: c.id }); toast('Transferencia confirmada'); cargar(); } catch (e) { toast(errorDe(e), 'error'); }
  };
  const rechazar = async (c: Comprobante) => {
    try { await sa.post(`/comprobantes/${c.id}/rechazar`); toast('Comprobante rechazado'); cargar(); } catch (e) { toast(errorDe(e), 'error'); }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cobranzas</h1>
          <p className="text-sm text-slate-500">Todo en pesos y en hora de Argentina.</p>
        </div>
        <Exportar />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[['Facturado este mes', mesActual.facturado], ['Cobrado este mes', mesActual.cobrado], ['Pendiente este mes', mesActual.pendiente], ['Deuda vencida', d.morosos.reduce((a, x) => a + x.deuda, 0)]].map(([t, v]) => (
          <div key={t as string} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">{t}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{pesos(v as number)}</p>
          </div>
        ))}
      </div>

      {m.alerta && <Aviso tipo="error">Monotributo: llevás {pesos(m.ingresos_12_meses)} cobrados en 12 meses, el {m.porcentaje} % del tope de la categoría {m.categoria}. Revisá la recategorización.</Aviso>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card titulo="Últimos 12 meses">
          <div className="space-y-1.5" role="table" aria-label="Facturado y cobrado por mes">
            {d.meses.map((x) => (
              <div key={x.mes} role="row" className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-xs">
                <span role="cell" className="text-slate-500">{x.mes}</span>
                <div role="cell" className="space-y-0.5">
                  <div className="flex items-center gap-2"><div className="h-2 rounded bg-slate-300" style={{ width: `${(x.facturado / max) * 100}%`, minWidth: x.facturado ? 2 : 0 }} /><span className="text-slate-600 whitespace-nowrap">{pesos(x.facturado)}</span></div>
                  <div className="flex items-center gap-2"><div className="h-2 rounded bg-emerald-500" style={{ width: `${(x.cobrado / max) * 100}%`, minWidth: x.cobrado ? 2 : 0 }} /><span className="text-emerald-700 whitespace-nowrap">{pesos(x.cobrado)}</span></div>
                </div>
              </div>
            ))}
            <p className="pt-2 text-xs text-slate-500"><span className="inline-block h-2 w-3 rounded bg-slate-300" /> facturado · <span className="inline-block h-2 w-3 rounded bg-emerald-500" /> cobrado</p>
          </div>
        </Card>
        <div className="space-y-4">
          <Card titulo={`Morosos (${d.morosos.length})`}>
            {d.morosos.length === 0 ? <p className="text-sm text-slate-500">Nadie con pagos vencidos.</p> : (
              <ul className="divide-y divide-slate-100">
                {d.morosos.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <button className="font-medium text-slate-800 hover:underline" onClick={() => ir(`/t/${x.id}/facturacion`)}>{x.nombre}</button>
                    <span className="text-slate-600">{pesos(x.deuda)} · <b>{x.dias_atraso} días</b> · {ESTADO_COBRANZA[x.cobranza_estado] || x.cobranza_estado}{x.mora_pausada ? ' · mora pausada' : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card titulo="Próximos cobros (31 días)">
            {d.proximos.length === 0 ? <p className="text-sm text-slate-500">No hay cobros en los próximos días.</p> : (
              <ul className="divide-y divide-slate-100">
                {d.proximos.map((x) => (
                  <li key={x.tenant_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <button className="text-slate-800 hover:underline" onClick={() => ir(`/t/${x.tenant_id}/facturacion`)}>{x.nombre}</button>
                    <span className="text-slate-600">{dmy(x.fecha)} · {pesos(x.total)}{x.debito ? ' · débito' : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card titulo={`Transferencias por confirmar (${d.comprobantes.length})`}>
        {d.comprobantes.length === 0 ? <p className="text-sm text-slate-500">No hay comprobantes nuevos.</p> : (
          <ul className="divide-y divide-slate-100">
            {d.comprobantes.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <p className="font-medium text-slate-800">{c.tenant} · {c.descripcion}</p>
                  <p className="text-xs text-slate-500">Monto a recibir {pesos(c.monto_transferencia ?? c.total)} · subido por {c.subido_por}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variante="secundario" onClick={() => descargar(`/comprobantes/${c.id}`, c.nombre || 'comprobante')}>Ver comprobante</Button>
                  <Button onClick={() => confirmar(c)}>Confirmar pago</Button>
                  <Button variante="fantasma" onClick={() => rechazar(c)}>Rechazar</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Monotributo m={m} onGuardado={cargar} />
        <AjusteIPC ipc={d.ipc} onListo={cargar} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DatosTransferencia inicial={d.ajustes.transferencia} />
        <Card titulo="Banderas">
          <ul className="space-y-1 text-sm">
            {BANDERAS.map(([k, l]) => <li key={k} className="flex justify-between"><span className="text-slate-700">{l}</span><span className={d.banderas[k] ? 'font-medium text-emerald-700' : 'text-slate-400'}>{d.banderas[k] ? 'Prendida' : 'Apagada'}</span></li>)}
          </ul>
          <p className="mt-3 text-xs text-slate-500">Se prenden con variables de Railway (ver MERCADOPAGO-SETUP.md y ARCA-FACTURACION.md). Recargo por mora: {d.ajustes.mora_recargo_pct} %. Bloque: +{d.ajustes.bloque_conversaciones} conversaciones por {pesos(d.ajustes.bloque_precio)}, hasta {d.ajustes.bloques_max_mes} por mes. Descuento por setup al 100 %: {d.ajustes.setup_descuento_pct} %.</p>
          <Button variante="secundario" className="mt-3" onClick={async () => { try { const r = await sa.post('/cobranzas/correr'); toast(`Listo: ${r.data.abonos.length} cobro(s) nuevo(s)`); cargar(); } catch (e) { toast(errorDe(e), 'error'); } }}>Correr cobros y mora ahora</Button>
        </Card>
      </div>

      <Simulacro />
    </div>
  );
}

type Simul = {
  desde: string; hasta: string;
  generaria: { tenant_id: number; nombre: string; razon_social: string | null; email: string | null; periodo: string; fecha: string; vence: string; total: number; medio: string; atrasado: boolean; items: { concepto: string; importe: number }[] }[];
  recargos: { cobro_id: number; nombre: string; descripcion: string; fecha: string; recargo: number }[];
  excluidos: { tenant_id: number; nombre: string; motivo: string }[];
  resumen: { cobros: number; total: number; recargos: number; total_recargos: number };
};

/** Simulacro: qué harían las cobranzas automáticas, sin crear cobros ni avisar a nadie. */
function Simulacro() {
  const [s, setS] = useState<Simul | null>(null);
  const [dias, setDias] = useState('31');
  const [cargando, setCargando] = useState(false);
  const correr = async () => {
    setCargando(true);
    try { setS((await sa.get('/cobranzas/simulacro', { params: { dias } })).data); } catch (e) { toast(errorDe(e), 'error'); } finally { setCargando(false); }
  };
  return (
    <Card titulo="Simulacro de cobranzas automáticas">
      <p className="text-sm text-slate-600">Muestra qué cobros generaría y qué recargos aplicaría, sin crear nada, sin cobrar y sin avisar a nadie. Demos, cuentas internas y pruebas no entran.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-32"><Field label="Próximos días"><Select value={dias} onChange={(e) => setDias(e.target.value)}><option value="7">7</option><option value="31">31</option><option value="62">62</option><option value="92">92</option></Select></Field></div>
        <Button disabled={cargando} onClick={correr}>{cargando ? 'Simulando…' : 'Simular'}</Button>
      </div>
      {s && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="font-medium text-slate-800">Del {dmy(s.desde)} al {dmy(s.hasta)}: {s.resumen.cobros} cobro(s) por {pesos(s.resumen.total)}{s.resumen.recargos ? ` y ${s.resumen.recargos} recargo(s) por ${pesos(s.resumen.total_recargos)}` : ''}.</p>
          {s.generaria.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {s.generaria.map((c) => (
                <li key={`${c.tenant_id}-${c.periodo}`} className="flex flex-wrap justify-between gap-2 p-2">
                  <span><b>{c.nombre}</b>{c.razon_social ? ` (${c.razon_social})` : ''} · abono {c.periodo} · {c.medio}{c.atrasado ? ' · atrasado: se generaría hoy' : ''}<span className="block text-xs text-slate-500">{c.items.map((i) => `${i.concepto}: ${pesos(i.importe)}`).join(' · ')}{c.email ? ` · aviso a ${c.email}` : ' · sin email de facturación'}</span></span>
                  <span className="text-right"><b>{pesos(c.total)}</b><span className="block text-xs text-slate-500">el {dmy(c.fecha)}, vence {dmy(c.vence)}</span></span>
                </li>
              ))}
            </ul>
          )}
          {s.recargos.length > 0 && <ul className="space-y-1 text-xs text-slate-600">{s.recargos.map((r) => <li key={r.cobro_id}>Recargo de {pesos(r.recargo)} a {r.nombre} por el cobro #{r.cobro_id} ({r.descripcion}) el {dmy(r.fecha)}</li>)}</ul>}
          {s.excluidos.length > 0 && <p className="text-xs text-slate-500">Fuera del simulacro: {s.excluidos.map((x) => `${x.nombre} (${x.motivo})`).join(' · ')}</p>}
        </div>
      )}
    </Card>
  );
}

function Exportar() {
  const hoy = new Date().toISOString().slice(0, 10);
  const [desde, setDesde] = useState(`${hoy.slice(0, 4)}-01-01`);
  const [hasta, setHasta] = useState(hoy);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
      <Field label="Hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
      <Button variante="secundario" onClick={() => descargar(`/cobranzas/exportar?desde=${desde}&hasta=${hasta}`, `cobranzas-${desde}-a-${hasta}.xlsx`).catch((e) => toast(errorDe(e), 'error'))}>Exportar a Excel</Button>
    </div>
  );
}

function Monotributo({ m, onGuardado }: { m: Mono; onGuardado: () => void }) {
  const [cat, setCat] = useState(m.categoria);
  const [topes, setTopes] = useState(Object.entries(m.topes).map(([k, v]) => `${k}=${v}`).join('\n'));
  const [desde, setDesde] = useState(m.vigencia);
  const guardar = async () => {
    try {
      const obj = Object.fromEntries(topes.split(/\n|,/).map((l) => l.trim()).filter(Boolean).map((l) => { const [k, v] = l.split('='); return [k.trim().toUpperCase(), Number(String(v).replace(/\./g, '').replace(',', '.'))]; }));
      await sa.put('/cobranzas/ajustes', { monotributo_categoria: cat, monotributo_topes: obj, monotributo_topes_desde: desde });
      toast('Topes de monotributo guardados');
      onGuardado();
    } catch (e) { toast(errorDe(e), 'error'); }
  };
  const pct = m.porcentaje ?? 0;
  return (
    <Card titulo="Monotributo: ingresos de 12 meses">
      <p className="text-sm text-slate-700">{pesos(m.ingresos_12_meses)} de {pesos(m.tope)} (categoría {m.categoria}, topes desde {m.vigencia})</p>
      <div className="mt-2 h-2 rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Ingresos contra el tope">
        <div className={`h-2 rounded-full ${pct >= 80 ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">{pct} % · aviso al 80 %</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Mi categoría"><Select value={cat} onChange={(e) => setCat(e.target.value)}>{'ABCDEFGHIJK'.split('').map((c) => <option key={c}>{c}</option>)}</Select></Field>
        <Field label="Vigentes desde (YYYY-MM)"><Input value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
      </div>
      <Field label="Topes anuales (uno por línea: F=45151659)" ayuda="ARCA los actualiza cada seis meses">
        <textarea className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" rows={3} value={topes} onChange={(e) => setTopes(e.target.value)} />
      </Field>
      <Button variante="secundario" onClick={guardar}>Guardar topes</Button>
    </Card>
  );
}

function AjusteIPC({ ipc, onListo }: { ipc: IPC[]; onListo: () => void }) {
  const minimo = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const [pct, setPct] = useState('');
  const [desde, setDesde] = useState(minimo);
  const [ocupado, setOcupado] = useState(false);
  const programar = async () => {
    setOcupado(true);
    try {
      const r = await sa.post('/cobranzas/ipc', { porcentaje: Number(pct.replace(',', '.')), aplica_desde: desde });
      toast(`Ajuste programado: se avisó a ${r.data.avisados} cliente(s)`);
      setPct('');
      onListo();
    } catch (e) { toast(errorDe(e), 'error'); } finally { setOcupado(false); }
  };
  return (
    <Card titulo="Ajuste por IPC">
      <p className="text-sm text-slate-600">Cargá el IPC del trimestre: se aplica a todos los abonos (planes y precios acordados) desde la fecha que elijas, y los clientes reciben el aviso ahora (al menos 10 días antes).</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="IPC del trimestre (%)"><Input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="7,5" /></Field>
        <Field label="Se aplica desde"><Input type="date" min={minimo} value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
      </div>
      <Button disabled={ocupado || !pct} onClick={programar}>{ocupado ? 'Programando…' : 'Programar y avisar'}</Button>
      {ipc.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-slate-600">
          {ipc.map((x) => <li key={x.id}>{x.porcentaje} % desde el {dmy(x.aplica_desde)} · {x.estado} · {x.creado_por}</li>)}
        </ul>
      )}
    </Card>
  );
}

function DatosTransferencia({ inicial }: { inicial: Transferencia }) {
  const [t, setT] = useState(inicial);
  const set = (k: keyof Transferencia) => (e: { target: { value: string } }) => setT({ ...t, [k]: e.target.value });
  const guardar = async () => {
    try { await sa.put('/cobranzas/ajustes', { transferencia: t }); toast('Datos para transferir guardados'); } catch (e) { toast(errorDe(e), 'error'); }
  };
  return (
    <Card titulo="Datos para transferir (los ve el cliente)">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Titular"><Input value={t.titular} onChange={set('titular')} /></Field>
        <Field label="CUIT"><Input value={t.cuit} onChange={set('cuit')} inputMode="numeric" /></Field>
        <Field label="Banco / billetera"><Input value={t.banco} onChange={set('banco')} /></Field>
        <Field label="Alias"><Input value={t.alias} onChange={set('alias')} /></Field>
        <Field label="CBU (22 números)"><Input value={t.cbu} onChange={set('cbu')} inputMode="numeric" /></Field>
        <Field label="CVU (22 números)"><Input value={t.cvu} onChange={set('cvu')} inputMode="numeric" /></Field>
      </div>
      <Button variante="secundario" onClick={guardar}>Guardar</Button>
    </Card>
  );
}
