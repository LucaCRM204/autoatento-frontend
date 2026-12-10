/**
 * Mi cuenta → Facturación (dueño / admin): plan y conversaciones del mes,
 * próximo cobro y medio de pago (débito automático con Mercado Pago),
 * pagar deuda (Mercado Pago o transferencia con monto único + comprobante),
 * comprar bloques por adelantado, historial de cobros con facturas en PDF
 * y datos de facturación.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

type Item = { concepto: string; cantidad: number; unitario: number; importe: number };
type Cobro = {
  id: number; tipo: string; periodo: string | null; descripcion: string; fecha: string; vence: string; estado: 'pendiente' | 'pagado' | 'vencido' | 'anulado';
  subtotal: number; recargo: number; total: number; monto_transferencia: number | null; items: Item[]; pagado_at: string | null; pagado_monto: number | null;
  medio_pago: string | null; comprobante_pendiente: boolean; facturas: { id: number; tipo: string; numero: string; fecha: string; importe: number; homologacion: boolean }[];
};
type Datos = { razon_social: string | null; doc_tipo: 'CUIT' | 'DNI' | null; doc_numero: string | null; condicion_iva: string | null; email_facturacion: string | null; domicilio: string | null; telefono_whatsapp: string | null };
type Vista = {
  plan: { nombre: string; precio_mensual: number; conversaciones_mes: number | null; usuarios_incluidos: number | null; precio_usuario_extra: number; por_usuario?: boolean; precio_usuario_volumen?: number | null; usuarios_volumen_desde?: number | null };
  conversaciones: { mes: string; cupo_plan: number | null; usadas: number; bloques: number; bloques_max: number; capacidad: number | null; restantes: number | null; tope_alcanzado: boolean };
  asistente: { usadas: number; cupo: number };
  bloque: { conversaciones: number; precio: number };
  cobranza: { estado: string; dias_atraso: number; deuda: number; mensaje: string | null };
  proximo_cobro: { fecha: string; total: number; items: Item[] } | null;
  medio_pago: { mercadopago: boolean; debito: string | null; debito_activo: boolean; medio_caido: boolean; link_debito: string | null };
  transferencia: { titular: string; cuit: string; banco: string; cbu: string; cvu: string; alias: string };
  datos: Datos | null;
  cobros: Cobro[];
};

const pesos = (n: number) => n.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 });
const dmy = (f: string | null) => (f ? f.slice(0, 10).split('-').reverse().join('/') : '');
const errorDe = (e: unknown, def: string) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error || def;
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none';
const ESTADO: Record<Cobro['estado'], { txt: string; cls: string }> = {
  pendiente: { txt: 'Pendiente', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  vencido: { txt: 'Vencido', cls: 'bg-red-50 text-red-700 border-red-200' },
  pagado: { txt: 'Pagado', cls: 'bg-green-50 text-green-700 border-green-200' },
  anulado: { txt: 'Anulado', cls: 'bg-gray-50 text-gray-500 border-gray-200' },
};
const MEDIO: Record<string, string> = { mp_suscripcion: 'Débito automático', mp_checkout: 'Mercado Pago', transferencia: 'Transferencia', transferencia_mp: 'Transferencia', manual: 'Manual' };

export default function MiCuentaFacturacion() {
  const [v, setV] = useState<Vista | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState('');

  const cargar = useCallback(() => api.get('/facturacion').then((r) => { setV(r.data); setError(''); }).catch((e) => setError(errorDe(e, 'No se pudo cargar la facturación'))), []);
  useEffect(() => {
    cargar();
    const p = new URLSearchParams(window.location.search);
    if (p.get('pago') === 'ok') {
      setMsg({ tipo: 'ok', texto: 'Recibimos tu pago. En unos minutos se acredita y lo vas a ver acá.' });
      // Al volver del checkout se busca el pago en Mercado Pago, sin esperar el aviso
      api.post('/facturacion/verificar').then((r) => {
        if (r.data.pagados?.length) setMsg({ tipo: 'ok', texto: '¡Listo! Tu pago ya está acreditado.' });
        cargar();
      }).catch(() => {});
    }
    if (p.get('pago') === 'pendiente') setMsg({ tipo: 'ok', texto: 'Tu pago quedó pendiente (por ejemplo, Rapipago o Pago Fácil). Se acredita cuando lo pagues.' });
    if (p.get('debito') === 'ok') setMsg({ tipo: 'ok', texto: 'Listo: adheriste el débito automático.' });
  }, [cargar]);

  const accion = async (clave: string, fn: () => Promise<void>) => {
    setOcupado(clave);
    setMsg(null);
    try { await fn(); } catch (e) { setMsg({ tipo: 'error', texto: errorDe(e, 'No se pudo completar') }); } finally { setOcupado(''); }
  };
  const pagar = (c: Cobro) => accion(`pagar-${c.id}`, async () => { const r = await api.post(`/facturacion/cobros/${c.id}/pagar`); window.location.href = r.data.link; });
  const debito = () => accion('debito', async () => { const r = await api.post('/facturacion/debito'); window.location.href = r.data.link; });

  if (error) return <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{error}</div>;
  if (!v) return <p className="text-sm text-gray-500">Cargando…</p>;
  const abiertos = v.cobros.filter((c) => c.estado === 'pendiente' || c.estado === 'vencido');
  const conv = v.conversaciones;
  const pct = conv.capacidad ? Math.min(100, Math.round((conv.usadas / conv.capacidad) * 100)) : 0;

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <p className="text-sm text-gray-500">Mi cuenta</p>
        <h2 className="text-2xl font-bold text-gray-900">Facturación</h2>
      </div>
      {msg && <div role="status" className={`rounded-lg border p-3 text-sm ${msg.tipo === 'ok' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'}`}>{msg.texto}</div>}
      {v.cobranza.mensaje && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{v.cobranza.mensaje}</div>}

      <div className="grid gap-4 md:grid-cols-3">
        <section className="bg-white border border-gray-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gray-500">Tu plan</h3>
          <p className="mt-1 text-xl font-bold text-gray-900">{v.plan.nombre}</p>
          <p className="text-sm text-gray-600">{pesos(v.plan.precio_mensual)} {v.plan.por_usuario ? 'por usuario activo por mes' : 'por mes'}</p>
          {v.plan.por_usuario && v.plan.precio_usuario_volumen != null && v.plan.usuarios_volumen_desde != null && <p className="mt-1 text-xs text-gray-500">Desde {v.plan.usuarios_volumen_desde} usuarios activos: {pesos(v.plan.precio_usuario_volumen)} por usuario</p>}
          {!v.plan.por_usuario && v.plan.usuarios_incluidos !== null && <p className="mt-1 text-xs text-gray-500">{v.plan.usuarios_incluidos} usuarios incluidos · usuario extra {pesos(v.plan.precio_usuario_extra)}/mes</p>}
        </section>
        <section className="bg-white border border-gray-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gray-500">Conversaciones de {conv.mes}</h3>
          {conv.capacidad === null ? <p className="mt-1 text-sm text-gray-600">Tu plan no incluye el bot de WhatsApp.</p> : (
            <>
              <p className="mt-1 text-xl font-bold text-gray-900">{conv.usadas} <span className="text-sm font-normal text-gray-500">de {conv.capacidad}</span></p>
              <div className="mt-2 h-2 rounded-full bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Conversaciones usadas">
                <div className={`h-2 rounded-full ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                {conv.cupo_plan} del plan{conv.bloques ? ` + ${conv.bloques} bloque${conv.bloques > 1 ? 's' : ''}` : ''}. Una conversación es cada contacto distinto que atiende el bot en el mes.
                Si pasás el cupo, el bot sigue y se suma un bloque de +{v.bloque.conversaciones} por {pesos(v.bloque.precio)}.
              </p>
            </>
          )}
        </section>
        <section className="bg-white border border-gray-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-gray-500">Próximo cobro</h3>
          {v.proximo_cobro ? (
            <>
              <p className="mt-1 text-xl font-bold text-gray-900">{pesos(v.proximo_cobro.total)}</p>
              <p className="text-sm text-gray-600">el {dmy(v.proximo_cobro.fecha)}</p>
              <ul className="mt-2 space-y-0.5 text-xs text-gray-500">{v.proximo_cobro.items.map((i) => <li key={i.concepto}>{i.concepto}: {pesos(i.importe)}</li>)}</ul>
            </>
          ) : <p className="mt-1 text-sm text-gray-600">Todavía no hay cobros programados.</p>}
        </section>
      </div>

      <section className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
        <h3 className="font-semibold text-gray-800">Medio de pago</h3>
        {v.medio_pago.debito_activo ? (
          <p className="text-sm text-gray-700">✅ Débito automático activo con Mercado Pago: el abono se cobra solo cada mes.</p>
        ) : v.medio_pago.medio_caido ? (
          <p className="text-sm text-red-700">Mercado Pago dio de baja tu débito automático (la tarjeta fue rechazada). Cargá otra tarjeta para que no se corte el servicio.</p>
        ) : (
          <p className="text-sm text-gray-700">{v.medio_pago.mercadopago ? 'Adherí tu tarjeta de crédito o débito una sola vez y el abono se cobra solo cada mes.' : 'Por ahora el abono se paga por transferencia.'}</p>
        )}
        {v.medio_pago.mercadopago && (
          <div className="flex flex-wrap gap-2">
            {v.medio_pago.link_debito && <a href={v.medio_pago.link_debito} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">Terminar la adhesión</a>}
            <button onClick={debito} disabled={ocupado === 'debito'} className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              {v.medio_pago.debito_activo ? 'Cambiar la tarjeta' : v.medio_pago.medio_caido ? 'Cargar otra tarjeta' : 'Adherir débito automático'}
            </button>
          </div>
        )}
      </section>

      {abiertos.length > 0 && (
        <section className="bg-white border border-gray-200 rounded-xl p-4 space-y-4">
          <h3 className="font-semibold text-gray-800">Para pagar</h3>
          {abiertos.map((c) => <CobroAbierto key={c.id} c={c} v={v} ocupado={ocupado} pagar={pagar} onSubido={(t) => { setMsg({ tipo: 'ok', texto: t }); cargar(); }} onError={(t) => setMsg({ tipo: 'error', texto: t })} />)}
        </section>
      )}

      {conv.capacidad !== null && <ComprarBloques v={v} onListo={(t, link) => { if (link) window.location.href = link; else { setMsg({ tipo: 'ok', texto: t }); cargar(); } }} onError={(t) => setMsg({ tipo: 'error', texto: t })} />}

      <section className="bg-white border border-gray-200 rounded-xl p-4">
        <h3 className="font-semibold text-gray-800 mb-3">Historial de cobros y facturas</h3>
        {v.cobros.length === 0 ? <p className="text-sm text-gray-500">Todavía no hay cobros.</p> : (
          <ul className="divide-y divide-gray-100">
            {v.cobros.map((c) => (
              <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{c.descripcion}</p>
                  <p className="text-xs text-gray-500">{dmy(c.fecha)}{c.estado === 'pagado' && c.pagado_at ? ` · pagado el ${new Date(c.pagado_at).toLocaleDateString('es-AR')}${c.medio_pago ? ` (${MEDIO[c.medio_pago] || c.medio_pago})` : ''}` : ` · vence ${dmy(c.vence)}`}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-gray-900">{pesos(c.estado === 'pagado' && c.pagado_monto !== null ? c.pagado_monto : c.total)}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs ${ESTADO[c.estado].cls}`}>{ESTADO[c.estado].txt}</span>
                  {c.facturas.map((f) => <DescargarFactura key={f.id} f={f} />)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DatosFacturacion inicial={v.datos} onGuardado={(nv) => { setV(nv); setMsg({ tipo: 'ok', texto: 'Datos de facturación guardados' }); }} />
    </div>
  );
}

function Copiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={() => { navigator.clipboard?.writeText(texto).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }).catch(() => {}); }}
      className="ml-2 text-xs text-blue-600 hover:underline" aria-label={`Copiar ${etiqueta}`}>{ok ? 'Copiado' : 'Copiar'}</button>
  );
}

function CobroAbierto({ c, v, ocupado, pagar, onSubido, onError }: { c: Cobro; v: Vista; ocupado: string; pagar: (c: Cobro) => void; onSubido: (t: string) => void; onError: (t: string) => void }) {
  const [transferir, setTransferir] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const t = v.transferencia;
  const hayDatos = !!(t.cbu || t.cvu || t.alias);
  const subir = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return onError('El comprobante pesa más de 5 MB');
    setSubiendo(true);
    try {
      const base64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(new Error('No se pudo leer el archivo')); r.readAsDataURL(file); });
      const r = await api.post(`/facturacion/cobros/${c.id}/comprobante`, { base64, mime: file.type, nombre: file.name });
      onSubido(r.data.mensaje);
    } catch (e) {
      onError(errorDe(e, 'No se pudo subir el comprobante'));
    } finally {
      setSubiendo(false);
    }
  };
  return (
    <div className="rounded-lg border border-gray-200 p-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-800">{c.descripcion}</p>
          <p className="text-xs text-gray-500">Vence el {dmy(c.vence)}{c.recargo > 0 ? ` · incluye recargo por mora de ${pesos(c.recargo)}` : ''}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-bold text-gray-900">{pesos(c.total)}</p>
          <span className={`rounded-full border px-2 py-0.5 text-xs ${ESTADO[c.estado].cls}`}>{ESTADO[c.estado].txt}</span>
        </div>
      </div>
      <ul className="text-xs text-gray-500 space-y-0.5">{c.items.map((i) => <li key={i.concepto}>{i.concepto}{i.cantidad > 1 ? ` × ${i.cantidad}` : ''}: {pesos(i.importe)}</li>)}</ul>
      <div className="flex flex-wrap gap-2">
        {v.medio_pago.mercadopago && (
          <button onClick={() => pagar(c)} disabled={ocupado === `pagar-${c.id}`} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {ocupado === `pagar-${c.id}` ? 'Abriendo…' : 'Pagar con Mercado Pago'}
          </button>
        )}
        <button onClick={() => setTransferir((x) => !x)} aria-expanded={transferir} className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50">Pagar por transferencia</button>
      </div>
      {v.medio_pago.mercadopago && <p className="text-xs text-gray-500">Con Mercado Pago: tarjeta de crédito en cuotas o débito, dinero en cuenta, Rapipago o Pago Fácil.</p>}
      {transferir && (
        <div className="rounded-lg bg-gray-50 p-3 text-sm space-y-1">
          {!hayDatos ? <p className="text-gray-600">Escribinos por WhatsApp y te pasamos los datos para transferir.</p> : (
            <>
              <p className="text-gray-800">Transferí <b>exactamente {pesos(c.monto_transferencia ?? c.total)}</b><Copiar texto={(c.monto_transferencia ?? c.total).toFixed(2).replace('.', ',')} etiqueta="monto" /> <span className="text-xs text-gray-500">(los centavos nos sirven para identificar tu pago)</span></p>
              {t.titular && <p>Titular: {t.titular}{t.cuit ? ` · CUIT ${t.cuit}` : ''}{t.banco ? ` · ${t.banco}` : ''}</p>}
              {t.cbu && <p>CBU: <span className="font-mono">{t.cbu}</span><Copiar texto={t.cbu} etiqueta="CBU" /></p>}
              {t.cvu && <p>CVU: <span className="font-mono">{t.cvu}</span><Copiar texto={t.cvu} etiqueta="CVU" /></p>}
              {t.alias && <p>Alias: <span className="font-mono">{t.alias}</span><Copiar texto={t.alias} etiqueta="alias" /></p>}
            </>
          )}
          {c.comprobante_pendiente ? <p className="pt-1 text-green-700">Ya recibimos tu comprobante: lo estamos revisando.</p> : (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              {subiendo ? 'Subiendo…' : 'Subir comprobante (PDF o foto)'}
              <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" disabled={subiendo}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) subir(f); e.target.value = ''; }} />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function ComprarBloques({ v, onListo, onError }: { v: Vista; onListo: (t: string, link: string | null) => void; onError: (t: string) => void }) {
  const [cant, setCant] = useState(1);
  const [ocupado, setOcupado] = useState(false);
  const comprar = async () => {
    setOcupado(true);
    try {
      const r = await api.post('/facturacion/bloques', { cantidad: cant });
      onListo(`Generamos el cobro de ${pesos(r.data.cobro.total)}. Pagalo por transferencia con el monto ${pesos(r.data.cobro.monto_transferencia)} y se suman las conversaciones.`, r.data.link);
    } catch (e) {
      onError(errorDe(e, 'No se pudo generar la compra'));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
      <h3 className="font-semibold text-gray-800">Comprar conversaciones por adelantado</h3>
      <p className="text-sm text-gray-600">Cada bloque suma +{v.bloque.conversaciones} conversaciones a este mes por {pesos(v.bloque.precio)}.</p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="cant-bloques" className="text-sm text-gray-700">Bloques</label>
        <select id="cant-bloques" value={cant} onChange={(e) => setCant(Number(e.target.value))} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          {[1, 2, 3].map((n) => <option key={n} value={n}>{n} (+{n * v.bloque.conversaciones}) · {pesos(n * v.bloque.precio)}</option>)}
        </select>
        <button onClick={comprar} disabled={ocupado} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">{ocupado ? 'Generando…' : 'Comprar'}</button>
      </div>
    </section>
  );
}

function DescargarFactura({ f }: { f: Cobro['facturas'][number] }) {
  const bajar = async () => {
    const r = await api.get(`/facturacion/facturas/${f.id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${f.tipo === 'factura_c' ? 'Factura-C' : 'Nota-de-credito-C'}-${f.numero}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <button onClick={bajar} className="text-xs text-blue-600 hover:underline" title={f.homologacion ? 'Comprobante de prueba (homologación)' : undefined}>
      {f.tipo === 'factura_c' ? 'Factura' : 'Nota de crédito'} {f.numero} (PDF)
    </button>
  );
}

function DatosFacturacion({ inicial, onGuardado }: { inicial: Datos | null; onGuardado: (v: Vista) => void }) {
  const [d, setD] = useState<Datos>(inicial || { razon_social: '', doc_tipo: 'CUIT', doc_numero: '', condicion_iva: 'monotributo', email_facturacion: '', domicilio: '', telefono_whatsapp: '' });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const set = (k: keyof Datos) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value });
  const guardar = async () => {
    setOcupado(true);
    setError('');
    try { onGuardado((await api.put('/facturacion/datos', d)).data); } catch (e) { setError(errorDe(e, 'No se pudo guardar')); } finally { setOcupado(false); }
  };
  return (
    <section className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
      <h3 className="font-semibold text-gray-800">Datos de facturación</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="f-razon" className="block text-sm font-medium text-gray-700 mb-1">Razón social o nombre</label><input id="f-razon" className={input} value={d.razon_social || ''} onChange={set('razon_social')} /></div>
        <div className="flex gap-2">
          <div className="w-28"><label htmlFor="f-doctipo" className="block text-sm font-medium text-gray-700 mb-1">Documento</label>
            <select id="f-doctipo" className={input} value={d.doc_tipo || 'CUIT'} onChange={set('doc_tipo')}><option>CUIT</option><option>DNI</option></select></div>
          <div className="flex-1"><label htmlFor="f-doc" className="block text-sm font-medium text-gray-700 mb-1">Número</label><input id="f-doc" inputMode="numeric" className={input} value={d.doc_numero || ''} onChange={set('doc_numero')} /></div>
        </div>
        <div><label htmlFor="f-iva" className="block text-sm font-medium text-gray-700 mb-1">Condición frente al IVA</label>
          <select id="f-iva" className={input} value={d.condicion_iva || 'monotributo'} onChange={set('condicion_iva')}>
            <option value="monotributo">Monotributo</option><option value="responsable_inscripto">Responsable inscripto</option><option value="exento">Exento</option><option value="consumidor_final">Consumidor final</option>
          </select></div>
        <div><label htmlFor="f-email" className="block text-sm font-medium text-gray-700 mb-1">Email de facturación</label><input id="f-email" type="email" className={input} value={d.email_facturacion || ''} onChange={set('email_facturacion')} /></div>
        <div className="sm:col-span-2"><label htmlFor="f-dom" className="block text-sm font-medium text-gray-700 mb-1">Domicilio</label><input id="f-dom" className={input} value={d.domicilio || ''} onChange={set('domicilio')} /></div>
        <div><label htmlFor="f-wa" className="block text-sm font-medium text-gray-700 mb-1">WhatsApp para avisos de pago (opcional)</label><input id="f-wa" inputMode="tel" className={input} value={d.telefono_whatsapp || ''} onChange={set('telefono_whatsapp')} placeholder="5491112345678" /></div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button onClick={guardar} disabled={ocupado} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">{ocupado ? 'Guardando…' : 'Guardar'}</button>
    </section>
  );
}
