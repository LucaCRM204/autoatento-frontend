import { useEffect, useState, useCallback, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { BACKEND_ROOT, getTenantSlug, avisarSuspendido } from '../tenant/store';

export interface RealtimeNotification {
  id: string;
  type: 'lead_created' | 'lead_updated' | 'lead_deleted' | 'lead_assigned' | 'lead_reassigned_away' | 'message' | 'alert' | 'warning';
  title: string;
  message: string;
  timestamp: string | Date;
  read: boolean;
  severity?: 'info' | 'warning' | 'error' | 'success';
  leadId?: number;
  /** Si viene, la notificación es solo para ese usuario. */
  targetUserId?: number;
}

/** Lead tal como lo manda el servidor (fila de la tabla leads). Los cambios los emite solo el servidor. */
export type LeadSocket = Record<string, unknown> & { id: number };

interface UseRealtimeOptions {
  onLeadCreated?: (lead: LeadSocket) => void;
  onLeadUpdated?: (lead: LeadSocket) => void;
  onLeadDeleted?: (leadId: number) => void;
  onNotification?: (notification: RealtimeNotification) => void;
  /** Alguien cambió roles o permisos de la cuenta (nombre, color, permisos, orden). */
  onRolesActualizados?: () => void;
  /** Se creó, editó o dio de baja un usuario (o se le cambió el rol). */
  onUsuariosActualizados?: (data: { userId?: number }) => void;
  /** Cambió algo de MI acceso: se recargan mis permisos sin volver a entrar. */
  onPermisosActualizados?: () => void;
  /** Cambió una venta del scoring, o me llegó una alerta o un mensaje del scoring. */
  onScoring?: () => void;
  /** Token de la sesión: el socket se (re)conecta cuando cambia. Si no se pasa, usa el de localStorage. */
  token?: string | null;
}

export function useRealtime(options: UseRealtimeOptions = {}) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState<number[]>([]);
  const [notifications, setNotifications] = useState<RealtimeNotification[]>([]);
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const token = options.token === undefined ? localStorage.getItem('token') : options.token;
  const slug = getTenantSlug();

  useEffect(() => {
    if (!token || !slug) return;

    // Socket.io conecta a la raíz del server, no a /api. El handshake lleva el tenant.
    const newSocket = io(BACKEND_ROOT, {
      auth: { token, tenant: slug },
      transports: ['websocket', 'polling'],
    });

    // Sin logs en la consola: el estado de la conexión se ve en el indicador "en vivo"
    newSocket.on('connect', () => setIsConnected(true));
    newSocket.on('disconnect', () => setIsConnected(false));
    newSocket.on('connect_error', () => setIsConnected(false));

    // El panel de Alluma CRM suspendió o dio de baja la cuenta
    newSocket.on('tenant:estado', (data: { estado: string; mensaje?: string }) => {
      if (data?.estado !== 'activo') avisarSuspendido(data?.mensaje);
    });

    newSocket.on('users:online', (userIds: number[]) => {
      setOnlineUsers(userIds);
    });

    newSocket.on('lead:created', (lead: LeadSocket) => optionsRef.current.onLeadCreated?.(lead));
    newSocket.on('lead:updated', (lead: LeadSocket) => optionsRef.current.onLeadUpdated?.(lead));
    newSocket.on('lead:deleted', (leadId: number) => optionsRef.current.onLeadDeleted?.(leadId));
    newSocket.on('roles:actualizados', () => optionsRef.current.onRolesActualizados?.());
    newSocket.on('usuarios:actualizados', (d: { userId?: number }) => optionsRef.current.onUsuariosActualizados?.(d || {}));
    newSocket.on('permisos:actualizados', () => optionsRef.current.onPermisosActualizados?.());
    for (const ev of ['scoring:actualizado', 'scoring:alerta', 'scoring:mensaje_nuevo']) newSocket.on(ev, () => optionsRef.current.onScoring?.());

    newSocket.on('notification', (notification: RealtimeNotification) => {
      setNotifications(prev => [notification, ...prev]);
      optionsRef.current.onNotification?.(notification);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, slug]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, read: true } : n)
    );
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  return {
    socket,
    isConnected,
    onlineUsers,
    notifications,
    markNotificationRead,
    clearNotifications,
  };
}
