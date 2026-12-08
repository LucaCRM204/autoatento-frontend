/**
 * Elegir una contraseña nueva cuando hay que cambiarla (la puso otro, o el dueño / PymeAtenta pidió que
 * la cambie). Hasta cambiarla, el CRM no deja hacer otra cosa. También sirve para "Cambiar mi contraseña".
 */
import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { mensajeDeError } from '../ui/avisos';

const MIN = 8;
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500';

export default function CambiarClave({ obligatorio = false, onListo, onSalir }: { obligatorio?: boolean; onListo: (token: string) => void; onSalir?: () => void }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [nueva2, setNueva2] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (nueva.length < MIN) return setError(`La contraseña nueva tiene que tener al menos ${MIN} caracteres`);
    if (nueva !== nueva2) return setError('Las contraseñas nuevas no coinciden');
    setOcupado(true);
    try {
      const { data } = await api.post('/auth/cambiar-clave', { actual, nueva });
      onListo(data.token);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cambiar la contraseña'));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4">
      <h1 className="text-xl font-bold text-gray-900">{obligatorio ? 'Elegí una contraseña nueva' : 'Cambiar mi contraseña'}</h1>
      {obligatorio && <p className="text-sm text-gray-600">Antes de seguir tenés que elegir una contraseña propia. Nadie más la va a conocer.</p>}
      <input type="password" className={input} placeholder="Contraseña actual" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" autoFocus required />
      <input type="password" className={input} placeholder={`Contraseña nueva (mínimo ${MIN} caracteres)`} value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" required />
      <input type="password" className={input} placeholder="Repetila" value={nueva2} onChange={(e) => setNueva2(e.target.value)} autoComplete="new-password" required />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={ocupado} className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium disabled:opacity-50">
        {ocupado ? 'Guardando…' : 'Guardar contraseña'}
      </button>
      {onSalir && <button type="button" onClick={onSalir} className="w-full text-sm text-gray-600 hover:text-gray-900">{obligatorio ? 'Salir' : 'Cancelar'}</button>}
      <p className="text-xs text-gray-500">Al cambiarla se cierran tus otras sesiones abiertas.</p>
    </form>
  );
}
