import type {
  GameType,
  PlayerPublic,
  QuestionCategory,
  QuestionDTO,
  RoomStateDTO,
} from '@sipaling/shared';

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    if (window.location.port === '3000') {
      return `${window.location.protocol}//${window.location.hostname}:4000`;
    }
    return '';
  }
  return 'http://localhost:4000';
}

export function resolveAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  if (
    avatarUrl.startsWith('http://') ||
    avatarUrl.startsWith('https://') ||
    avatarUrl.startsWith('data:')
  ) {
    return avatarUrl;
  }
  return `${getApiBaseUrl()}${avatarUrl}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${getApiBaseUrl()}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function createRoomApi(gameType: GameType = 'SI_PALING'): Promise<{
  code: string;
  hostToken: string;
  state: RoomStateDTO;
}> {
  return request('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ gameType }),
  });
}

export async function getRoomStateApi(
  roomCode: string,
  playerToken?: string | null
): Promise<RoomStateDTO> {
  return request(`/api/rooms/${encodeURIComponent(roomCode.trim().toUpperCase())}`, {
    headers: playerToken ? { 'x-player-token': playerToken } : {},
  });
}

export async function verifyHostApi(
  roomCode: string,
  hostToken: string
): Promise<{ valid: boolean; state: RoomStateDTO }> {
  return request(`/api/rooms/${encodeURIComponent(roomCode.trim().toUpperCase())}/host/verify`, {
    method: 'POST',
    headers: { 'x-host-token': hostToken },
    body: JSON.stringify({ hostToken }),
  });
}

export async function addPlayerApi(
  roomCode: string,
  hostToken: string,
  name: string
): Promise<{ player: PlayerPublic; state: RoomStateDTO }> {
  return request(`/api/rooms/${encodeURIComponent(roomCode)}/players`, {
    method: 'POST',
    headers: { 'x-host-token': hostToken },
    body: JSON.stringify({ name }),
  });
}

export async function renamePlayerApi(
  roomCode: string,
  hostToken: string,
  playerId: string,
  name: string
): Promise<{ player: PlayerPublic; state: RoomStateDTO }> {
  return request(`/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}`, {
    method: 'PATCH',
    headers: { 'x-host-token': hostToken },
    body: JSON.stringify({ name }),
  });
}

export async function removePlayerApi(
  roomCode: string,
  hostToken: string,
  playerId: string
): Promise<{ ok: boolean; state: RoomStateDTO }> {
  return request(`/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}`, {
    method: 'DELETE',
    headers: { 'x-host-token': hostToken },
  });
}

export async function releasePlayerApi(
  roomCode: string,
  hostToken: string,
  playerId: string
): Promise<{ ok: boolean; state: RoomStateDTO }> {
  return request(
    `/api/rooms/${encodeURIComponent(roomCode)}/players/${encodeURIComponent(playerId)}/release`,
    {
      method: 'POST',
      headers: { 'x-host-token': hostToken },
    }
  );
}

export async function listQuestionsApi(
  roomCode?: string,
  category?: QuestionCategory
): Promise<{ questions: QuestionDTO[] }> {
  const params = new URLSearchParams();
  if (roomCode) params.set('roomCode', roomCode);
  if (category) params.set('category', category);
  const qs = params.toString();
  return request(`/api/questions${qs ? `?${qs}` : ''}`);
}

export async function createQuestionApi(
  roomCode: string,
  hostToken: string,
  text: string,
  category: QuestionCategory
): Promise<{ question: QuestionDTO }> {
  return request('/api/questions', {
    method: 'POST',
    headers: { 'x-host-token': hostToken },
    body: JSON.stringify({ roomCode, text, category }),
  });
}

export async function updateQuestionApi(
  id: string,
  roomCode: string,
  hostToken: string,
  data: { text?: string; category?: QuestionCategory }
): Promise<{ question: QuestionDTO }> {
  return request(`/api/questions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'x-host-token': hostToken },
    body: JSON.stringify({ roomCode, ...data }),
  });
}

export async function deleteQuestionApi(
  id: string,
  roomCode: string,
  hostToken: string
): Promise<{ ok: boolean }> {
  return request(
    `/api/questions/${encodeURIComponent(id)}?roomCode=${encodeURIComponent(roomCode)}`,
    {
      method: 'DELETE',
      headers: { 'x-host-token': hostToken },
    }
  );
}
