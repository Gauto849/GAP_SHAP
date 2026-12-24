'use client';

import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { useSession } from 'next-auth/react';

const SOCKET_SERVER_URL = "https://gap-shap-2.onrender.com";

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { data: session, status } = useSession();
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const socketRef = useRef(null);

  useEffect(() => {
    if (status === "loading" || status === "unauthenticated") return;

    // Avoid creating a second connection if one already exists
    if (socketRef.current) return;

    const socketInstance = io(SOCKET_SERVER_URL, {
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socketRef.current = socketInstance;
    setSocket(socketInstance);
    socketInstance.connect();

    socketInstance.on('connect', () => {
      setIsConnected(true);
      if (session?.user?.email) {
        socketInstance.emit('setup_presence', session.user.email.toLowerCase().trim());
      }
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    socketInstance.on('update_users_list', (users) => {
      setOnlineUsers(users);
    });

    // NOTE: no disconnect on cleanup here — this provider should persist
    // for the lifetime of the authenticated session, not per-page.
    return () => {
      // Only tear down listeners, not the connection itself,
      // since this provider wraps the whole app.
    };
  }, [status, session]);

  // Disconnect cleanly on logout
  useEffect(() => {
    if (status === "unauthenticated" && socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocket(null);
      setIsConnected(false);
    }
  }, [status]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, onlineUsers }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}