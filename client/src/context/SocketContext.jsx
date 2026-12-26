import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);
const SOCKET_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

export function SocketProvider({ children }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      auth: token ? { token } : {},
    });
    setSocket(s);
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    // Instant kick-out when Owner disables an account.
    s.on('force_logout', (payload) => {
      const reason = payload?.reason || 'You are not authorized';
      window.dispatchEvent(new CustomEvent('auth:force-logout', { detail: { reason } }));
    });
    const onAnalystSelected = () => {
      try { s.emit('sync_admin_room'); } catch {}
    };
    window.addEventListener('analyst:selected', onAnalystSelected);
    return () => {
      window.removeEventListener('analyst:selected', onAnalystSelected);
      s.close();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  const value = useMemo(() => ({ socket, connected }), [socket, connected]);
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  return useContext(SocketContext);
}
