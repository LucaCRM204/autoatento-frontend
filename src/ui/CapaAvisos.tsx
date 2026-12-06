/** Dibuja los avisos (toasts) y el modal de confirmación de src/ui/avisos.ts. */
import { useEffect, useRef, useState } from 'react';
import { EVENTO_AVISO, EVENTO_CONFIRMAR, type PedidoConfirmacion, type TipoAviso } from './avisos';

type Pendiente = PedidoConfirmacion & { resolve: (ok: boolean, valor?: string) => void };

const COLOR: Record<TipoAviso, string> = {
  ok: 'bg-emerald-700',
  error: 'bg-red-600',
  info: 'bg-slate-900',
};

export default function CapaAvisos() {
  const [lista, setLista] = useState<{ id: number; mensaje: string; tipo: TipoAviso }[]>([]);
  const [pedido, setPedido] = useState<Pendiente | null>(null);
  const botonOk = useRef<HTMLButtonElement>(null);
  const campoRef = useRef<HTMLInputElement>(null);
  const [valor, setValor] = useState('');

  useEffect(() => {
    const onAviso = (e: Event) => {
      const { mensaje, tipo } = (e as CustomEvent).detail as { mensaje: string; tipo: TipoAviso };
      const id = Date.now() + Math.random();
      setLista((l) => [...l.slice(-3), { id, mensaje, tipo }]);
      setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), tipo === 'error' ? 7000 : 4000);
    };
    const onConfirmar = (e: Event) => {
      const p = (e as CustomEvent).detail as Pendiente;
      setValor(p.campo?.valorInicial || '');
      setPedido(p);
    };
    window.addEventListener(EVENTO_AVISO, onAviso);
    window.addEventListener(EVENTO_CONFIRMAR, onConfirmar);
    return () => {
      window.removeEventListener(EVENTO_AVISO, onAviso);
      window.removeEventListener(EVENTO_CONFIRMAR, onConfirmar);
    };
  }, []);

  const abierto = !!pedido;
  const conCampo = !!pedido?.campo;
  useEffect(() => {
    if (!abierto) return;
    if (conCampo) campoRef.current?.focus(); else botonOk.current?.focus();
  }, [abierto, conCampo]);

  useEffect(() => {
    if (!pedido) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const faltaTexto = !!pedido?.campo && !pedido.campo.opcional && !valor.trim();
  const cerrar = (ok: boolean) => {
    if (ok && faltaTexto) return;
    pedido?.resolve(ok, valor);
    setPedido(null);
  };

  return (
    <>
      <div className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:w-96 z-[200] space-y-2" role="status" aria-live="polite">
        {lista.map((t) => (
          <div key={t.id} className={`rounded-lg px-4 py-3 text-sm shadow-lg text-white whitespace-pre-line ${COLOR[t.tipo]}`}>
            <div className="flex items-start gap-3">
              <span className="flex-1">{t.mensaje}</span>
              <button className="opacity-70 hover:opacity-100" aria-label="Cerrar aviso" onClick={() => setLista((l) => l.filter((x) => x.id !== t.id))}>✕</button>
            </div>
          </div>
        ))}
      </div>
      {pedido && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/50 p-4" onClick={() => cerrar(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="confirmar-titulo" className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 id="confirmar-titulo" className="text-lg font-semibold text-gray-900">{pedido.titulo}</h3>
            {pedido.texto && <p className="mt-2 text-sm text-gray-600 whitespace-pre-line">{pedido.texto}</p>}
            {pedido.campo && (
              <input
                ref={campoRef}
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') cerrar(true); }}
                placeholder={pedido.campo.placeholder}
                aria-label={pedido.titulo}
                className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500"
              />
            )}
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50" onClick={() => cerrar(false)}>
                {pedido.cancelarTexto || 'Cancelar'}
              </button>
              <button ref={botonOk} disabled={faltaTexto} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${pedido.peligro ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`} onClick={() => cerrar(true)}>
                {pedido.confirmarTexto || 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
