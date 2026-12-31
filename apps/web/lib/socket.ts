import { io, type Socket } from 'socket.io-client';
import type { SocketAck } from '@sipaling/shared';

export function getSocketBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SOCKET_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    if (window.location.port === '3000') {
      return `${window.location.protocol}//${window.location.hostname}:4000`;
    }
    return window.location.origin;
  }
  return 'http://localhost:4000';
}

export function createArcadeSocket(): Socket {
  return io(getSocketBaseUrl(), {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    reconnectionDelayMax: 4000,
  });
}

export function emitWithAck<T = unknown>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<SocketAck<T>> {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err: Error | null, response: SocketAck<T>) => {
      if (err) {
        resolve({ ok: false, error: 'Koneksi ke server timeout, coba lagi.' });
        return;
      }
      resolve(response ?? { ok: false, error: 'Tidak ada respons dari server' });
    });
  });
}
