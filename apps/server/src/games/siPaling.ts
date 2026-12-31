import type { PlayerPublic, QuestionCategory, RoundRankingEntry, RoundResultDTO } from '@sipaling/shared';

export function buildRoundResult(params: {
  roundId: string;
  roundNumber: number;
  questionText: string;
  questionCategory: QuestionCategory;
  players: PlayerPublic[];
  votes: Array<{ targetPlayerId: string }>;
}): RoundResultDTO {
  const counts = new Map<string, number>();
  for (const player of params.players) {
    counts.set(player.id, 0);
  }

  for (const vote of params.votes) {
    counts.set(vote.targetPlayerId, (counts.get(vote.targetPlayerId) ?? 0) + 1);
  }

  const rankings: RoundRankingEntry[] = params.players
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      votes: counts.get(p.id) ?? 0,
      avatarUrl: p.avatarUrl,
    }))
    .filter((entry) => entry.votes > 0)
    .sort((a, b) => {
      if (b.votes !== a.votes) return b.votes - a.votes;
      return a.name.localeCompare(b.name);
    });

  const winnerVoteCount = rankings.length > 0 ? rankings[0].votes : 0;
  const winners =
    winnerVoteCount > 0 ? rankings.filter((entry) => entry.votes === winnerVoteCount) : [];

  return {
    roundId: params.roundId,
    roundNumber: params.roundNumber,
    questionText: params.questionText,
    questionCategory: params.questionCategory,
    totalVotes: params.votes.length,
    winnerVoteCount,
    winners,
    rankings,
    isTie: winners.length > 1,
  };
}
