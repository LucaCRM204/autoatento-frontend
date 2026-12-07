/**
 * Panel → tenant → Facturación: datos de facturación y alta, precio acordado
 * (abono, usuario extra, bloque, setup; con historial), cobrar setup, mora
 * (pausar, unos días más, condonar recargo), cobros con sus acciones y facturas.
 */
import { useCallback, useEffect, useState } from 'react';
import { sa, errorDe, type Tenant } from './api';
import { Button, Card, Field, Input, Select, Aviso, Confirmar } from './ui';
import { toast } from './formato';
import { pesos, dmy, ESTADO_COBRANZA, descargar } from './cobranzasUtil';
import { mostrarLinkCopiable } from '../components/mostrarLink';

type Precio = { valor: number | null; origen: string };
type Cobro = {
  id: number; tipo: string; periodo: string | null; descripcion: string; fecha: string; vence: string; vence_efectivo: string; prorroga_dias: number; estado: string;
  subtotal: number; recargo: number; recargo_aplicado: boolean; recargo_condonado: boolean; total: number; monto_transferencia: number | null;
  items: { concepto: string; cantidad: number; unitario: number; importe: number }[]; pagado_at: string | null; pagado_monto: number | null; medio_pago: string | null; confirmado_por: string | null; mp_init_point: string | null; anulado_por: string | null;
};
type Datos = {
  datos: null | { tipo_cuenta: 'cliente' | 'demo' | 'interno' | 'prueba'; razon_social: string | null; doc_tipo: string | null; doc_numero: string | null; condicion_iva: string | null; email_facturacion: string | null; domicilio: string | null; telefono_whatsapp: string | null; fecha_alta: string | null; no_facturar: boolean; mora_pausada: boolean; mora_pausada_por: string | null; cobranza_estado: string; dias_atraso: number; mp_preapproval_estado: string | null; medio_caido: boolean; saldo_recargos: number; setup_entrega_monto: number | null; setup_entregado_at: string | null; setup_entregado_por: string | null };
  precios: { plan: { nombre: string }; abono: Precio; usuario_extra: Precio; bloque: Precio; setup: Precio };
  precios_historial: { id: number; desde_periodo: string; efectivos: Record<string, number | null> | null; motivo: string | null; por: string; created_at: string }[];
  precios_por_mes: { periodo: string; estado: string; abono: number | null; usuario_extra: number | null; bloque: number | null }[];
  conversaciones: { mes: string; cupo_plan: number | null; usadas: number; bloques: number; capacidad: number | null };
  proximo: { fecha: string; total: number } | null;
  cobros: Cobro[];
  comprobantes: { id: number; cobro_id: number; nombre: string; estado: string; subido_por: string; revisado_por: string | null }[];
  facturas: { id: number; cobro_id: number; tipo: string; punto_venta: number; numero: number | null; estado: string; error: string | null; homologacion: boolean; cae: string | null }[];
  banderas: Record<string, boolean>;
};
const TIPO_CUENTA: Record<string, string> = { cliente: 'cliente', demo: 'demo de ventas', interno: 'interna', prueba: 'de prueba' };
const ESTADO_COBRO: Record<string, string> = { pendiente: 'text-amber-700', vencido: 'text-red-700', pagado: 'text-emerald-700', anulado: 'text-slate-400' };
const nro = (f: { punto_venta: number; numero: number | null }) => `${String(f.punto_venta).padStart(5, '0')}-${String(f.numero ?? 0).padStart(8, '0')}`;

export default function TenantFacturacion({ t }: { t: Tenant }) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState('');
  const cargar = useCallback(() => { sa.get(`/tenants/${t.id}/facturacion`).then((r) => { setD(r.data); setError(''); }).catch((e) => setError(errorDe(e))); }, [t.id]);
  useEffect(cargar, [cargar]);
  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!d) return <p className="text-sm text-slate-500">Cargando…</p>;
  const f = d.datos;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1">Estado: <b>{ESTADO_COBRANZA[f?.cobranza_estado || 'al_dia']}</b>{f?.dias_atraso ? ` · ${f.dias_atraso} días` : ''}</span>
        {f?.tipo_cuenta && f.tipo_cuenta !== 'cliente' && <span className="rounded-full border border-slate-300 bg-slate-100 px-3 py-1 text-slate-700">Cuenta {TIPO_CUENTA[f.tipo_cuenta]}</span>}
        {f?.no_facturar && <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-800">No facturar</span>}
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1">Débito: {f?.mp_preapproval_estado || 'no adherido'}{f?.medio_caido ? ' (caído)' : ''}</span>
        {d.conversaciones.capacidad !== null && <span className="rounded-full border border-slate-200 bg-white px-3 py-1">Conversaciones {d.conversaciones.mes}: {d.conversaciones.usadas} de {d.conversaciones.capacidad}{d.conversaciones.bloques ? ` (${d.conversaciones.bloques} bloques)` : ''}</span>}
        {d.proximo && <span className="rounded-full border border-slate-200 bg-white px-3 py-1">Próximo cobro: {dmy(d.proximo.fecha)} · {pesos(d.proximo.total)}</span>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DatosCliente t={t} f={f} onGuardado={cargar} />
        <PreciosAcordados t={t} d={d} onGuardado={cargar} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CobrarSetup t={t} setup={d.precios.setup.valor} f={f} onListo={cargar} />
        <Card titulo="Mora">
          <p className="text-sm text-slate-600">Vencimiento: 5 días corridos. Recargo del 5 % una vez por cobro; +10 días el bot sin IA; +20 solo lectura; +45 baja. Al pagar vuelve todo solo.</p>
          {f?.mora_pausada && <p className="mt-2 text-sm text-amber-700">Mora pausada por {f.mora_pausada_por}.</p>}
          {Number(f?.saldo_recargos) > 0 && <p className="mt-2 text-sm text-slate-600">Recargos pendientes para el próximo abono: {pesos(f?.saldo_recargos)}</p>}
          <Button variante="secundario" className="mt-3" onClick={async () => { try { await sa.post(`/tenants/${t.id}/mora`, { pausada: !f?.mora_pausada }); toast(f?.mora_pausada ? 'Mora reanudada' : 'Mora pausada'); cargar(); } catch (e) { toast(errorDe(e), 'error'); } }}>
            {f?.mora_pausada ? 'Reanudar la mora' : 'Pausar la mora'}
          </Button>
        </Card>
      </div>
      {d.banderas.mercadopago && f && (f.tipo_cuenta || 'cliente') === 'cliente' && <DebitoAutomatico t={t} f={f} onListo={cargar} />}
      <ListaCobros d={d} onCambio={cargar} />
    </div>
  );
}

/** Link para que el cliente adhiera la tarjeta (débito automático del abono). Se le pasa en la llamada del alta. */
function DebitoAutomatico({ t, f, onListo }: { t: Tenant; f: NonNullable<Datos['datos']>; onListo: () => void }) {
  const [ocupado, setOcupado] = useState(false);
  const activo = f.mp_preapproval_estado === 'authorized' && !f.medio_caido;
  const generar = async () => {
    setOcupado(true);
    try {
      const r = await sa.post(`/tenants/${t.id}/debito/link`);
      mostrarLinkCopiable({
        titulo: 'Link de débito automático',
        mensaje: `Pasáselo al cliente: adhiere su tarjeta una sola vez y el abono (${pesos(r.data.monto)} el próximo mes) se cobra solo. Hasta que lo adhiera, cada mes le llega el link de pago.`,
        link: r.data.link,
      });
      onListo();
    } catch (e) {
      toast(errorDe(e), 'error');
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Card titulo="Débito automático">
      <p className="text-sm text-slate-600">
        {activo ? 'Adherido: el abono se cobra solo cada mes.' : f.medio_caido ? 'La tarjeta fue rechazada y Mercado Pago dio de baja el débito: generá un link nuevo para otra tarjeta.' : f.mp_preapproval_estado === 'pending' ? 'Link generado, todavía no adhirió la tarjeta.' : 'Todavía no adhirió la tarjeta.'}
      </p>
      {!f.email_facturacion && <p className="mt-2 text-sm text-amber-700">Falta el email de facturación (Mercado Pago lo pide).</p>}
      <Button variante="secundario" className="mt-3" disabled={ocupado || !f.email_facturacion} onClick={generar}>{ocupado ? 'Generando…' : activo ? 'Link para cambiar la tarjeta' : 'Link de débito automático'}</Button>
    </Card>
  );
}

function DatosCliente({ t, f, onGuardado }: { t: Tenant; f: Datos['datos']; onGuardado: () => void }) {
  const [v, setV] = useState({
    razon_social: f?.razon_social || '', doc_tipo: f?.doc_tipo || 'CUIT', doc_numero: f?.doc_numero || '', condicion_iva: f?.condicion_iva || 'monotributo',
    email_facturacion: f?.email_facturacion || '', domicilio: f?.domicilio || '', telefono_whatsapp: f?.telefono_whatsapp || '', fecha_alta: f?.fecha_alta || '', no_facturar: !!f?.no_facturar,
    tipo_cuenta: f?.tipo_cuenta || 'cliente',
  });
  const esCliente = v.tipo_cuenta === 'cliente';
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });
  const guardar = async () => {
    try { await sa.put(`/tenants/${t.id}/facturacion`, { ...v, fecha_alta: v.fecha_alta || null }); toast('Datos de facturación guardados'); onGuardado(); } catch (e) { toast(errorDe(e), 'error'); }
  };
  return (
    <Card titulo="Datos de facturación">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Razón social"><Input value={v.razon_social} onChange={set('razon_social')} /></Field>
        <div className="flex gap-2">
          <div className="w-24"><Field label="Doc."><Select value={v.doc_tipo} onChange={set('doc_tipo')}><option>CUIT</option><option>DNI</option></Select></Field></div>
          <div className="flex-1"><Field label="Número"><Input inputMode="numeric" value={v.doc_numero} onChange={set('doc_numero')} /></Field></div>
        </div>
        <Field label="Condición IVA"><Select value={v.condicion_iva} onChange={set('condicion_iva')}><option value="monotributo">Monotributo</option><option value="responsable_inscripto">Responsable inscripto</option><option value="exento">Exento</option><option value="consumidor_final">Consumidor final</option></Select></Field>
        <Field label="Email de facturación"><Input type="email" value={v.email_facturacion} onChange={set('email_facturacion')} /></Field>
        <div className="sm:col-span-2"><Field label="Domicilio"><Input value={v.domicilio} onChange={set('domicilio')} /></Field></div>
        <Field label="WhatsApp para avisos"><Input inputMode="tel" value={v.telefono_whatsapp} onChange={set('telefono_whatsapp')} /></Field>
        <Field label="Fecha de alta (día de cobro)" ayuda="Desde esta fecha se genera el abono cada mes"><Input type="date" value={v.fecha_alta} onChange={set('fecha_alta')} /></Field>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field label="Tipo de cuenta" ayuda={esCliente ? 'Se factura y cuenta en las métricas' : 'No se factura ni cuenta en cobranzas, mora, métricas ni monotributo'}>
          <Select value={v.tipo_cuenta} onChange={(e) => setV({ ...v, tipo_cuenta: e.target.value as typeof v.tipo_cuenta, no_facturar: e.target.value !== 'cliente' ? true : v.no_facturar })}>
            <option value="cliente">Cliente</option><option value="demo">Demo de ventas</option><option value="interno">Interna (PymeAtenta)</option><option value="prueba">Prueba</option>
          </Select>
        </Field>
        {esCliente && <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700"><input type="checkbox" checked={v.no_facturar} onChange={(e) => setV({ ...v, no_facturar: e.target.checked })} /> No facturar por ahora</label>}
      </div>
      <Button className="mt-3" onClick={guardar}>Guardar</Button>
    </Card>
  );
}

function PreciosAcordados({ t, d, onGuardado }: { t: Tenant; d: Datos; onGuardado: () => void }) {
  const p = d.precios;
  const ini = (x: Precio) => (x.origen === 'acordado' && x.valor !== null ? String(x.valor) : '');
  const [v, setV] = useState({ abono: ini(p.abono), usuario_extra: ini(p.usuario_extra), bloque: ini(p.bloque), setup: p.setup.valor !== null ? String(p.setup.valor) : '' });
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(/\./g, '').replace(',', '.')));
  const guardar = async () => {
    setOcupado(true);
    try {
      const r = await sa.put(`/tenants/${t.id}/precios`, { abono: num(v.abono), usuario_extra: num(v.usuario_extra), bloque: num(v.bloque), setup: num(v.setup), motivo: motivo || undefined });
      toast(`Precios guardados: rigen desde ${r.data.desde}${r.data.suscripcion ? (r.data.suscripcion.ok ? ' · débito actualizado' : ' · el débito no se pudo actualizar (la diferencia irá con link aparte)') : ''}. Se avisó al cliente.`);
      setMotivo('');
      onGuardado();
    } catch (e) { toast(errorDe(e), 'error'); } finally { setOcupado(false); }
  };
  const plan = (x: Precio) => (x.origen === 'plan' ? `Plan: ${pesos(x.valor)}` : undefined);
  return (
    <Card titulo={`Precio acordado (plan ${p.plan.nombre})`}>
      <p className="mb-3 text-xs text-slate-500">Vacío = toma el precio del plan. Al guardar se actualiza el débito automático desde el próximo cobro y el cliente recibe un aviso.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Abono mensual" ayuda={plan(p.abono)}><Input inputMode="decimal" placeholder={String(p.abono.valor ?? '')} value={v.abono} onChange={(e) => setV({ ...v, abono: e.target.value })} /></Field>
        <Field label="Usuario extra (por mes)" ayuda={plan(p.usuario_extra)}><Input inputMode="decimal" placeholder={String(p.usuario_extra.valor ?? '')} value={v.usuario_extra} onChange={(e) => setV({ ...v, usuario_extra: e.target.value })} /></Field>
        <Field label="Bloque de conversaciones" ayuda={plan(p.bloque)}><Input inputMode="decimal" placeholder={String(p.bloque.valor ?? '')} value={v.bloque} onChange={(e) => setV({ ...v, bloque: e.target.value })} /></Field>
        <Field label="Setup"><Input inputMode="decimal" value={v.setup} onChange={(e) => setV({ ...v, setup: e.target.value })} /></Field>
      </div>
      <Field label="Motivo (opcional)"><Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Precio de lanzamiento, acuerdo anual…" /></Field>
      <Button className="mt-2" disabled={ocupado} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar precios'}</Button>
      {(d.precios_historial.length > 0 || d.precios_por_mes.length > 0) && (
        <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 space-y-2">
          {d.precios_por_mes.length > 0 && (
            <div>
              <p className="font-medium text-slate-700">Precio de cada mes facturado</p>
              <ul className="mt-1 space-y-0.5">{d.precios_por_mes.map((m) => <li key={m.periodo}>{m.periodo}: abono {pesos(m.abono)}{m.usuario_extra ? ` · usuario extra ${pesos(m.usuario_extra)}` : ''}{m.bloque ? ` · bloque ${pesos(m.bloque)}` : ''} ({m.estado})</li>)}</ul>
            </div>
          )}
          {d.precios_historial.length > 0 && (
            <div>
              <p className="font-medium text-slate-700">Cambios de precio</p>
              <ul className="mt-1 space-y-0.5">{d.precios_historial.map((h) => <li key={h.id}>Desde {h.desde_periodo}: abono {pesos(h.efectivos?.abono)} · usuario {pesos(h.efectivos?.usuario_extra)} · bloque {pesos(h.efectivos?.bloque)}{h.efectivos?.setup ? ` · setup ${pesos(h.efectivos.setup)}` : ''} — {h.por}{h.motivo ? ` (${h.motivo})` : ''}</li>)}</ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function CobrarSetup({ t, setup, f, onListo }: { t: Tenant; setup: number | null; f: Datos['datos']; onListo: () => void }) {
  const [monto, setMonto] = useState(setup ? String(setup) : '');
  const [modalidad, setModalidad] = useState<'50' | '100'>('50');
  const [links, setLinks] = useState<{ id: number; descripcion: string; total: number; monto_transferencia: number; link: string | null }[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const cobrar = async () => {
    try {
      const r = await sa.post(`/tenants/${t.id}/setup`, { monto: Number(monto.replace(/\./g, '').replace(',', '.')), modalidad });
      setLinks(r.data.cobros);
      toast(modalidad === '50' ? 'Cobro del 50 % al inicio generado. El otro 50 % se genera al marcar "Entregado".' : 'Cobro de setup generado');
      onListo();
    } catch (e) { toast(errorDe(e), 'error'); }
  };
  const entregado = async () => {
    setOcupado(true);
    try {
      const r = await sa.post(`/tenants/${t.id}/setup/entregado`);
      setLinks([r.data.cobro]);
      toast('Entregado: se generó el cobro del 50 % a la entrega y se avisó al cliente');
      onListo();
    } catch (e) { toast(errorDe(e), 'error'); } finally { setOcupado(false); }
  };
  return (
    <Card titulo="Cobrar setup">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Precio del setup"><Input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} /></Field>
        <Field label="Modalidad"><Select value={modalidad} onChange={(e) => setModalidad(e.target.value as '50' | '100')}><option value="50">50 % ahora + 50 % a la entrega</option><option value="100">100 % con el descuento de la oferta</option></Select></Field>
      </div>
      <Button className="mt-2" disabled={!monto} onClick={cobrar}>Cobrar setup</Button>
      {f?.setup_entrega_monto ? (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>Falta el 50 % a la entrega: <b>{pesos(f.setup_entrega_monto)}</b>. Se cobra cuando lo marques como entregado.</p>
          <Button className="mt-2" disabled={ocupado} onClick={entregado}>{ocupado ? 'Generando…' : 'Entregado'}</Button>
        </div>
      ) : f?.setup_entregado_at ? <p className="mt-3 text-xs text-slate-500">Setup entregado el {dmy(f.setup_entregado_at.slice(0, 10))} ({f.setup_entregado_por}).</p> : null}
      {links.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm">
          {links.map((l) => <li key={l.id}>{l.descripcion}: {pesos(l.total)} (transferencia {pesos(l.monto_transferencia)}){l.link ? <> · <a className="text-blue-600 underline" href={l.link} target="_blank" rel="noreferrer">link de pago</a></> : ''}</li>)}
        </ul>
      )}
    </Card>
  );
}

function ListaCobros({ d, onCambio }: { d: Datos; onCambio: () => void }) {
  const [anular, setAnular] = useState<Cobro | null>(null);
  const hacer = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); onCambio(); } catch (e) { toast(errorDe(e), 'error'); } };
  const verificar = async (c: Cobro) => {
    try {
      const r = await sa.post(`/cobros/${c.id}/verificar`);
      const pagos: { estado: string }[] = r.data.pagos || [];
      if (r.data.pagado) toast(`Cobro #${c.id} pagado`);
      else toast(pagos.length ? `Mercado Pago tiene ${pagos.length} intento(s) de pago (${pagos.map((p) => p.estado).join(', ')}), ninguno aprobado` : 'Mercado Pago todavía no tiene pagos para este cobro', 'error');
      onCambio();
    } catch (e) { toast(errorDe(e), 'error'); }
  };
  return (
    <Card titulo={`Cobros (${d.cobros.length})`}>
      {d.cobros.length === 0 ? <p className="text-sm text-slate-500">Todavía no hay cobros. Se generan solos el día del alta de cada mes.</p> : (
        <ul className="divide-y divide-slate-100">
          {d.cobros.map((c) => {
            const abierto = c.estado === 'pendiente' || c.estado === 'vencido';
            const facts = d.facturas.filter((x) => x.cobro_id === c.id);
            const comps = d.comprobantes.filter((x) => x.cobro_id === c.id && x.estado === 'pendiente');
            return (
              <li key={c.id} className="py-3 space-y-1.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-800">#{c.id} · {c.descripcion}</p>
                    <p className="text-xs text-slate-500">{dmy(c.fecha)} · vence {dmy(c.vence_efectivo)}{c.prorroga_dias ? ` (+${c.prorroga_dias} días)` : ''}{c.recargo ? ` · recargo ${pesos(c.recargo)}` : ''}{c.recargo_condonado ? ' · recargo condonado' : ''}</p>
                    {c.estado === 'pagado' && <p className="text-xs text-slate-500">Pagado {pesos(c.pagado_monto)} · {c.medio_pago}{c.confirmado_por ? ` · ${c.confirmado_por}` : ''}</p>}
                    {c.anulado_por && <p className="text-xs text-slate-500">Anulado por {c.anulado_por}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-slate-900">{pesos(c.total)}</p>
                    <p className={`text-xs font-medium ${ESTADO_COBRO[c.estado]}`}>{c.estado}</p>
                    {abierto && c.monto_transferencia && <p className="text-xs text-slate-500">transf. {pesos(c.monto_transferencia)}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {abierto && d.banderas.mercadopago && <Button variante="secundario" onClick={() => hacer(async () => { const r = await sa.post(`/cobros/${c.id}/link`); await navigator.clipboard?.writeText(r.data.link).catch(() => {}); }, 'Link de pago copiado')}>Copiar link de pago</Button>}
                  {abierto && d.banderas.mercadopago && <Button variante="secundario" onClick={() => verificar(c)}>Verificar pago</Button>}
                  {abierto && comps.map((x) => <Button key={x.id} variante="secundario" onClick={() => descargar(`/comprobantes/${x.id}`, x.nombre || 'comprobante')}>Ver comprobante</Button>)}
                  {abierto && <Button onClick={() => hacer(() => sa.post(`/cobros/${c.id}/confirmar`, comps[0] ? { comprobante_id: comps[0].id } : {}), 'Pago confirmado')}>Confirmar transferencia</Button>}
                  {abierto && <Button variante="secundario" onClick={() => { const dias = Number(window.prompt('¿Cuántos días más?', '5')); if (dias) hacer(() => sa.post(`/cobros/${c.id}/prorroga`, { dias }), `Se dieron ${dias} días más`); }}>Unos días más</Button>}
                  {abierto && c.recargo_aplicado && !c.recargo_condonado && <Button variante="secundario" onClick={() => hacer(() => sa.post(`/cobros/${c.id}/condonar`), 'Recargo condonado')}>Condonar recargo</Button>}
                  {c.estado === 'pagado' && d.banderas.arca && !facts.some((x) => x.estado === 'emitida' && x.tipo === 'factura_c') && <Button variante="secundario" onClick={() => hacer(() => sa.post(`/cobros/${c.id}/factura`), 'Factura emitida')}>Emitir factura</Button>}
                  {facts.filter((x) => x.estado === 'emitida').map((x) => <Button key={x.id} variante="fantasma" onClick={() => descargar(`/facturas/${x.id}/pdf`, `${x.tipo === 'factura_c' ? 'Factura-C' : 'NC-C'}-${nro(x)}.pdf`)}>{x.tipo === 'factura_c' ? 'Factura' : 'Nota de crédito'} {nro(x)}{x.homologacion ? ' (prueba)' : ''}</Button>)}
                  {facts.filter((x) => x.estado === 'error').map((x) => <span key={x.id} className="text-xs text-red-600">Factura con error: {x.error}</span>)}
                  {c.estado !== 'anulado' && <Button variante="peligro" onClick={() => setAnular(c)}>Anular</Button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Confirmar abierto={!!anular} titulo={`Anular el cobro #${anular?.id}`} pedirMotivo peligro confirmarTexto="Anular"
        texto={anular?.estado === 'pagado' ? 'El cobro está pagado: si tenía factura se emite la nota de crédito. La devolución del dinero se hace aparte.' : 'El cobro deja de estar pendiente.'}
        onConfirmar={(motivo) => { const c = anular; setAnular(null); if (c) hacer(() => sa.post(`/cobros/${c.id}/anular`, { motivo }), 'Cobro anulado'); }}
        onCancelar={() => setAnular(null)} />
    </Card>
  );
}
