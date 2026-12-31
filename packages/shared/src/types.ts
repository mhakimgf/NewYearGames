import type { QuestionCategoryKey } from '@sipaling/config';

export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';
export type RoundStatus = 'PENDING' | 'VOTING' | 'CLOSED' | 'REVEALED' | 'SKIPPED';
export type QuestionCategory = QuestionCategoryKey;

export interface PlayerPublic {
  id: string;
  name: string;
  sortOrder: number;
  isClaimed: boolean;
  isConnected: boolean;
}

export interface QuestionDTO {
  id: string;
  text: string;
  category: QuestionCategory;
  isDefault: boolean;
  roomId: string | null;
}

export interface VotingProgressDTO {
  roundId: string;
  votedCount: number;
  connectedCount: number;
  totalPlayers: number;
}

export interface RoundRankingEntry {
  playerId: string;
  name: string;
  votes: number;
}

export interface RoundResultDTO {
  roundId: string;
  roundNumber: number;
  questionText: string;
  questionCategory: QuestionCategory;
  totalVotes: number;
  winnerVoteCount: number;
  winners: RoundRankingEntry[];
  rankings: RoundRankingEntry[];
  isTie: boolean;
}

export interface ActiveRoundDTO {
  id: string;
  roundNumber: number;
  questionId: string;
  questionText: string;
  questionCategory: QuestionCategory;
  status: RoundStatus;
  durationSeconds: number;
  startedAt: string | null;
  endsAt: string | null;
  votedCount: number;
  connectedCount: number;
  totalPlayers: number;
  result?: RoundResultDTO;
}

export interface AwardDTO {
  code: string;
  title: string;
  description: string;
  winnerPlayerIds: string[];
  winnerNames: string[];
  metricValue: number;
}

export interface PlayerStatsDTO {
  playerId: string;
  name: string;
  totalVotesReceived: number;
  categoryWins: number;
  categoriesWon: string[];
  roundsParticipated: number;
}

export interface RoomStateDTO {
  roomId: string;
  code: string;
  status: RoomStatus;
  serverNow: number;
  players: PlayerPublic[];
  connectedCount: number;
  claimedCount: number;
  totalPlayers: number;
  currentRoundNumber: number;
  activeRound: ActiveRoundDTO | null;
  completedRoundsCount: number;
  awards: AwardDTO[];
  stats: PlayerStatsDTO[];
  myPlayerId?: string;
  myHasVoted?: boolean;
}

export interface SocketAck<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}
