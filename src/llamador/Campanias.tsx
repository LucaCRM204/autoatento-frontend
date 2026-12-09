/** Lista de campañas y alta de una nueva. */
import { useState } from 'react';
import { llamador, type Resumen, ESTADOS, usd } from './api';
import { Boton, Campo, Chip, Tarjeta, input } from './ui';
import { avisar, mensajeDeError } from '../ui/avisos';

export default function Campanias({ res, onAbrir, onCambio }: { res: Resumen; onAbrir: (id: number) => void; onCambio: () => void }) {
  const [nueva, setNueva] = useState(false);
  const [nombre, setNombre] = useState('');
  const [objetivo, setObjetivo] = useState(res.objetivos[0]?.key || 'reactivar');
  const [detalle, setDetalle] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function crear() {
    setGuardando(true);
    try {
      const c = await llamador.crear({ nombre, objetivo, detalle_objetivo: detalle || null });
      avisar('Campaña creada: ahora cargá la base de leads', 'ok');
      setNueva(false); setNombre(''); setDetalle('');
      onCambio();
      onAbrir(c.id);
    } catch (e) { avisar(mensajeDeError(e), 'error'); } finally { setGuardando(false); }
  }

  return (
    <Tarjeta titulo="Campañas" extra={<Boton onClick={() => setNueva(!nueva)}>{nueva ? 'Cancelar' : 'Nueva campaña'}</Boton>}>
      {nueva && (
        <div className="mb-4 grid gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-3 md:grid-cols-3">
          <Campo t="Nombre"><input className={input} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej.: Consultas 2025 sin cerrar" /></Campo>
          <Campo t="Objetivo">
            <select className={input} value={objetivo} onChange={(e) => setObjetivo(e.target.value)}>
              {res.objetivos.map((o) => <option key={o.key} value={o.key}>{o.nombre}</option>)}
            </select>
          </Campo>
          <Campo t="Qué ofrecer o a qué invitar (opcional)" ayuda="Solo datos reales: el agente nunca inventa precios ni promociones.">
            <input className={input} value={detalle} onChange={(e) => setDetalle(e.target.value)} placeholder="Ej.: invitarlo a ver las nuevas unidades" />
          </Campo>
          <div className="md:col-span-3"><Boton disabled={!nombre.trim() || guardando} onClick={crear}>{guardando ? 'Creando…' : 'Crear campaña'}</Boton></div>
        </div>
      )}
      {!res.campanias.length && !nueva && <p className="text-sm text-gray-500">Todavía no hay campañas. Creá una, subí tu base de leads fríos (Excel o CSV) y probala en el Simulador antes de llamar.</p>}
      <div className="divide-y divide-gray-100">
        {res.campanias.map((c) => {
          const m = c.metricas;
          const avance = m && m.contactos ? Math.round(((m.terminados + m.excluidos) / m.contactos) * 100) : 0;
          return (
            <button key={c.id} type="button" onClick={() => onAbrir(c.id)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left hover:bg-gray-50">
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2"><span className="font-medium text-gray-900">{c.nombre}</span><Chip c={ESTADOS[c.estado].c}>{ESTADOS[c.estado].t}</Chip></div>
                <div className="text-xs text-gray-500">{res.objetivos.find((o) => o.key === c.objetivo)?.nombre}{c.pausa_motivo ? ` · ${c.pausa_motivo}` : ''}</div>
              </div>
              {m && (
                <div className="flex flex-wrap gap-4 text-xs text-gray-600">
                  <span>{m.contactos} contactos</span><span>{m.llamadas} llamados</span><span>{m.interesados + m.agendados} recuperados</span><span>{m.minutos} min</span><span>{usd(m.costo_usd)}</span>
                  <span className="w-24"><span className="block h-1.5 rounded bg-gray-200"><span className="block h-1.5 rounded bg-blue-500" style={{ width: `${avance}%` }} /></span>{avance}%</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </Tarjeta>
  );
}
