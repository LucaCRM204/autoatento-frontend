import { useState } from 'react';
import { Users, ChevronDown, ChevronUp } from 'lucide-react';
import { nombreRol, recibeLeads, type ConRol } from '../permisos';

interface UserPresencePanelProps {
  onlineUsers: number[];
  /** Usuarios que el que mira puede ver (ya filtrados por su alcance). */
  allUsers: (ConRol & { id: number; name: string; email?: string })[];
}

export function UserPresencePanel({ onlineUsers, allUsers }: UserPresencePanelProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const onlineUsersList = allUsers.filter(u => onlineUsers.includes(u.id));
  const offlineUsersList = allUsers.filter(u => !onlineUsers.includes(u.id) && recibeLeads(u));

  return (
    <div className="bg-gray-50 border border-borde rounded-lg p-3">
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between text-sm text-gray-700 hover:text-gray-900"
      >
        <div className="flex items-center gap-2">
          <Users size={16} />
          <span>Usuarios Online</span>
          <span className="bg-green-500 text-white text-xs px-2 py-0.5 rounded-full">
            {onlineUsersList.length}
          </span>
        </div>
        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {isExpanded && (
        <div className="mt-3 space-y-2">
          {/* Online */}
          <div>
            <p className="text-xs text-gray-500 mb-1">En línea</p>
            {onlineUsersList.length === 0 ? (
              <p className="text-xs text-gray-400 italic">Nadie conectado</p>
            ) : (
              <div className="space-y-1">
                {onlineUsersList.map(user => (
                  <div key={user.id} className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                    <span className="text-gray-800">{user.name}</span>
                    <span className="text-xs text-gray-500">({nombreRol(user)})</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Offline vendedores */}
          {offlineUsersList.length > 0 && (
            <div className="mt-2 pt-2 border-t border-borde">
              <p className="text-xs text-gray-500 mb-1">Desconectados que reciben leads</p>
              <div className="space-y-1">
                {offlineUsersList.slice(0, 5).map(user => (
                  <div key={user.id} className="flex items-center gap-2 text-sm">
                    <div className="w-2 h-2 bg-gray-500 rounded-full" />
                    <span className="text-gray-600">{user.name}</span>
                  </div>
                ))}
                {offlineUsersList.length > 5 && (
                  <p className="text-xs text-gray-500">
                    +{offlineUsersList.length - 5} más
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}