const PREFIX = 'sipaling_v1';

export interface StoredPlayerSession {
  roomCode: string;
  playerId: string;
  playerName: string;
  playerToken: string;
}

export interface StoredHostSession {
  roomCode: string;
  hostToken: string;
}

export function savePlayerSession(session: StoredPlayerSession): void {
  if (typeof window === 'undefined') return;
  const code = session.roomCode.toUpperCase();
  localStorage.setItem(`${PREFIX}_player_${code}`, JSON.stringify({ ...session, roomCode: code }));
  localStorage.setItem(`${PREFIX}_last_room`, code);
}

export function loadPlayerSession(roomCode: string): StoredPlayerSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(`${PREFIX}_player_${roomCode.toUpperCase()}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredPlayerSession;
  } catch {
    return null;
  }
}

export function clearPlayerSession(roomCode: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(`${PREFIX}_player_${roomCode.toUpperCase()}`);
}

export function saveHostSession(session: StoredHostSession): void {
  if (typeof window === 'undefined') return;
  const code = session.roomCode.toUpperCase();
  localStorage.setItem(`${PREFIX}_host`, JSON.stringify({ ...session, roomCode: code }));
  localStorage.setItem(`${PREFIX}_last_room`, code);
}

export function loadHostSession(): StoredHostSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(`${PREFIX}_host`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredHostSession;
  } catch {
    return null;
  }
}

export function clearHostSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(`${PREFIX}_host`);
}

export function getLastRoomCode(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(`${PREFIX}_last_room`) ?? '';
}
