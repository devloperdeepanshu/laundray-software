import { io } from 'socket.io-client';
import { getApiBaseUrl } from './api';

let socket = null;

export function getSocket() {
  const baseUrl = getApiBaseUrl();
  if (!socket || socket.io.uri !== baseUrl) {
    if (socket) {
      socket.disconnect();
    }
    socket = io(baseUrl, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
