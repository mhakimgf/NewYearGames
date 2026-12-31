import type {
  AnjingAskerStatDTO,
  PlayerPublic,
  SuitChoice,
  SuitOutcome,
} from '@sipaling/shared';

export function resolveSuit(
  challengerChoice: SuitChoice,
  answererChoice: SuitChoice
): SuitOutcome {
  if (challengerChoice === answererChoice) {
    return 'DRAW';
  }

  const challengerWins =
    (challengerChoice === 'BATU' && answererChoice === 'GUNTING') ||
    (challengerChoice === 'GUNTING' && answererChoice === 'KERTAS') ||
    (challengerChoice === 'KERTAS' && answererChoice === 'BATU');

  return challengerWins ? 'CHALLENGER_WON' : 'ANSWERER_WON';
}

export function computeAskerStats(
  players: PlayerPublic[],
  rounds: Array<{ status: string; askerPlayerId: string }>
): {
  askerStats: AnjingAskerStatDTO[];
  leastAskerIds: string[];
  minAskCount: number;
} {
  const counts = new Map<string, number>();
  for (const p of players) {
    counts.set(p.id, 0);
  }

  for (const r of rounds) {
    if (r.status === 'SKIPPED') continue;
    if (counts.has(r.askerPlayerId)) {
      counts.set(r.askerPlayerId, (counts.get(r.askerPlayerId) ?? 0) + 1);
    }
  }

  const askerStats: AnjingAskerStatDTO[] = players
    .map((p) => ({
      playerId: p.id,
      name: p.name,
      askCount: counts.get(p.id) ?? 0,
    }))
    .sort((a, b) => {
      if (a.askCount !== b.askCount) return a.askCount - b.askCount;
      return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
    });

  const minAskCount = askerStats.length > 0 ? askerStats[0].askCount : 0;
  const leastAskerIds = askerStats
    .filter((s) => s.askCount === minAskCount)
    .map((s) => s.playerId);

  return { askerStats, leastAskerIds, minAskCount };
}
