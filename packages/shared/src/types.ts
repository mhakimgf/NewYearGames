import type { QuestionCategoryKey } from '@sipaling/config';

export type RoomStatus = 'LOBBY' | 'IN_PROGRESS' | 'FINISHED';
export type RoundStatus = 'PENDING' | 'VOTING' | 'CLOSED' | 'REVEALED' | 'SKIPPED';
export type QuestionCategory = QuestionCategoryKey;

export type GameType = 'SI_PALING' | 'GAME_ANJING';
export type AnjingRoundStatus =
  | 'WRITING_QUESTION'
  | 'WAITING_ANSWER'
  | 'CHALLENGE_OPEN'
  | 'SUIT_DUEL'
  | 'ENDED_SECRET'
  | 'ENDED_REVEALED'
  | 'SKIPPED';
export type SuitChoice = 'BATU' | 'GUNTING' | 'KERTAS';
export type SuitOutcome = 'DRAW' | 'ANSWERER_WON' | 'CHALLENGER_WON';

export interface AnjingChallengeDTO {
  id: string;
  requesterPlayerId: string;
  requesterName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface AnjingAskerStatDTO {
  playerId: string;
  name: string;
  askCount: number;
}

export interface AnjingRoundPublicDTO {
  id: string;
  roundNumber: number;
  status: AnjingRoundStatus;
  askerPlayerId: string;
  askerName: string;
  answererPlayerId: string | null;
  answererName: string | null;
  answerTargetPlayerId: string | null;
  answerTargetPlayerName: string | null;
  challengerPlayerId: string | null;
  challengerName: string | null;
  suitAttempt: number;
  suitTargetWins: number;
  challengerSuitWins: number;
  answererSuitWins: number;
  challengerPicked: boolean;
  answererPicked: boolean;
  lastChallengerChoice: SuitChoice | null;
  lastAnswererChoice: SuitChoice | null;
  lastSuitOutcome: SuitOutcome | null;
  questionRevealed: boolean;
  revealedQuestionText: string | null;
  secretQuestionText?: string | null;
  mySuitChoice?: SuitChoice | null;
  challenges: AnjingChallengeDTO[];
}

export interface AnjingStateDTO {
  activeRound: AnjingRoundPublicDTO | null;
  completedRoundsCount: number;
  nextAskerPlayerId: string | null;
  nextAskerName: string | null;
  askerStats: AnjingAskerStatDTO[];
  leastAskerIds: string[];
  minAskCount: number;
}

export interface PlayerPublic {
  id: string;
  name: string;
  sortOrder: number;
  isClaimed: boolean;
  isConnected: boolean;
  avatarUrl: string | null;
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
  avatarUrl: string | null;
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
  gameType: GameType;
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
  anjing?: AnjingStateDTO | null;
  myPlayerId?: string;
  myHasVoted?: boolean;
}

export interface SocketAck<T = unknown> {
  ok: boolean;
  error?: string;
  data?: T;
}
