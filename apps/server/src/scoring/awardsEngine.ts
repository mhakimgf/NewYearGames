import type { AwardDTO, PlayerPublic, PlayerStatsDTO } from '@sipaling/shared';

export interface SessionRoundRecord {
  id: string;
  status: string;
  questionText: string;
  winnerPlayerIds: string[];
  votes: Array<{
    voterPlayerId: string;
    targetPlayerId: string;
  }>;
}

export function computeSessionStats(
  players: PlayerPublic[],
  rounds: SessionRoundRecord[]
): PlayerStatsDTO[] {
  const statsMap = new Map<string, PlayerStatsDTO>();
  for (const p of players) {
    statsMap.set(p.id, {
      playerId: p.id,
      name: p.name,
      totalVotesReceived: 0,
      categoryWins: 0,
      categoriesWon: [],
      roundsParticipated: 0,
    });
  }

  const completedRounds = rounds.filter((r) => r.status === 'REVEALED' || r.status === 'CLOSED');
  for (const round of completedRounds) {
    const votersInRound = new Set<string>();
    for (const vote of round.votes) {
      votersInRound.add(vote.voterPlayerId);
      const target = statsMap.get(vote.targetPlayerId);
      if (target) {
        target.totalVotesReceived += 1;
      }
    }

    for (const voterId of votersInRound) {
      const voter = statsMap.get(voterId);
      if (voter) voter.roundsParticipated += 1;
    }

    if (round.status === 'REVEALED') {
      for (const winnerId of round.winnerPlayerIds) {
        const winner = statsMap.get(winnerId);
        if (winner) {
          winner.categoryWins += 1;
          winner.categoriesWon.push(round.questionText);
        }
      }
    }
  }

  return Array.from(statsMap.values()).sort((a, b) => {
    if (b.categoryWins !== a.categoryWins) return b.categoryWins - a.categoryWins;
    if (b.totalVotesReceived !== a.totalVotesReceived) {
      return b.totalVotesReceived - a.totalVotesReceived;
    }
    return a.name.localeCompare(b.name);
  });
}

function pickTopAwardWinners(
  entries: Array<{ playerId: string; name: string; value: number }>,
  requirePositive = true
): { winnerPlayerIds: string[]; winnerNames: string[]; metricValue: number } {
  const eligible = requirePositive ? entries.filter((e) => e.value > 0) : entries;
  if (eligible.length === 0) {
    return { winnerPlayerIds: [], winnerNames: [], metricValue: 0 };
  }
  const maxValue = Math.max(...eligible.map((e) => e.value));
  const winners = eligible.filter((e) => e.value === maxValue);
  return {
    winnerPlayerIds: winners.map((w) => w.playerId),
    winnerNames: winners.map((w) => w.name),
    metricValue: maxValue,
  };
}

function pickKeywordAward(
  players: PlayerPublic[],
  rounds: SessionRoundRecord[],
  keywords: string[],
  fallbackStats: PlayerStatsDTO[]
): { winnerPlayerIds: string[]; winnerNames: string[]; metricValue: number } {
  const counts = new Map<string, number>();
  for (const p of players) counts.set(p.id, 0);

  let matchedAnyRound = false;
  for (const round of rounds) {
    if (round.status !== 'REVEALED' && round.status !== 'CLOSED') continue;
    const lowerText = round.questionText.toLowerCase();
    if (!keywords.some((kw) => lowerText.includes(kw))) continue;
    matchedAnyRound = true;
    for (const vote of round.votes) {
      counts.set(vote.targetPlayerId, (counts.get(vote.targetPlayerId) ?? 0) + 1);
    }
  }

  if (matchedAnyRound) {
    const entries = players.map((p) => ({
      playerId: p.id,
      name: p.name,
      value: counts.get(p.id) ?? 0,
    }));
    const picked = pickTopAwardWinners(entries, true);
    if (picked.winnerPlayerIds.length > 0) return picked;
  }

  // Fallback when specific themed questions were not played
  return pickTopAwardWinners(
    fallbackStats.map((s) => ({
      playerId: s.playerId,
      name: s.name,
      value: s.totalVotesReceived,
    })),
    true
  );
}

export function computeFinalAwards(
  players: PlayerPublic[],
  rounds: SessionRoundRecord[]
): AwardDTO[] {
  const stats = computeSessionStats(players, rounds);
  const revealedRounds = rounds.filter((r) => r.status === 'REVEALED');

  // 1. Most Voted Person: highest total votes received across all rounds
  const mostVoted = pickTopAwardWinners(
    stats.map((s) => ({ playerId: s.playerId, name: s.name, value: s.totalVotesReceived })),
    true
  );

  // 2. The People's Favorite: most category wins (ties allowed)
  const peoplesFavorite = pickTopAwardWinners(
    stats.map((s) => ({ playerId: s.playerId, name: s.name, value: s.categoryWins })),
    true
  );

  // 3. The Main Character: highest number of distinct rounds receiving at least 1 vote
  const distinctRoundsVotedFor = new Map<string, number>();
  for (const p of players) distinctRoundsVotedFor.set(p.id, 0);
  for (const r of revealedRounds) {
    const targets = new Set(r.votes.map((v) => v.targetPlayerId));
    for (const tid of targets) {
      distinctRoundsVotedFor.set(tid, (distinctRoundsVotedFor.get(tid) ?? 0) + 1);
    }
  }
  const mainCharacter = pickTopAwardWinners(
    players.map((p) => ({
      playerId: p.id,
      name: p.name,
      value: distinctRoundsVotedFor.get(p.id) ?? 0,
    })),
    true
  );

  // 4. The Unexpected One: most runner-up / non-winning votes received (high votes without winning the round)
  const runnerUpVotes = new Map<string, number>();
  for (const p of players) runnerUpVotes.set(p.id, 0);
  for (const r of revealedRounds) {
    const winnerSet = new Set(r.winnerPlayerIds);
    for (const v of r.votes) {
      if (!winnerSet.has(v.targetPlayerId)) {
        runnerUpVotes.set(v.targetPlayerId, (runnerUpVotes.get(v.targetPlayerId) ?? 0) + 1);
      }
    }
  }
  let unexpectedOne = pickTopAwardWinners(
    players.map((p) => ({
      playerId: p.id,
      name: p.name,
      value: runnerUpVotes.get(p.id) ?? 0,
    })),
    true
  );
  if (unexpectedOne.winnerPlayerIds.length === 0) {
    unexpectedOne = mostVoted;
  }

  // 5. Certified Late Person: votes on late/OTW/janji/acara questions
  const certifiedLate = pickKeywordAward(
    players,
    rounds,
    ['telat', 'otw', 'janji', 'datang tanpa tahu'],
    stats
  );

  // 6. Professional Overthinker: votes on menghilang/lupa/rahasia/menangis/detektif questions
  const overthinker = pickKeywordAward(
    players,
    rounds,
    ['menghilang', 'lupa', 'rahasia', 'menangis', 'detektif'],
    stats
  );

  // 7. Secret Celebrity: votes on artis/tiktok/viral/influencer/terkenal questions
  const secretCelebrity = pickKeywordAward(
    players,
    rounds,
    ['artis', 'tiktok', 'viral', 'influencer', 'terkenal'],
    stats
  );

  // 8. Most Unexpected Winner: winner with lowest total votes overall among round winners (dark horse!)
  const roundWinnerIds = new Set<string>();
  for (const r of revealedRounds) {
    for (const wid of r.winnerPlayerIds) roundWinnerIds.add(wid);
  }
  let mostUnexpectedWinner: { winnerPlayerIds: string[]; winnerNames: string[]; metricValue: number };
  if (roundWinnerIds.size > 0) {
    const winnerStats = stats.filter((s) => roundWinnerIds.has(s.playerId));
    const minVotes = Math.min(...winnerStats.map((s) => s.totalVotesReceived));
    const darkHorses = winnerStats.filter((s) => s.totalVotesReceived === minVotes);
    mostUnexpectedWinner = {
      winnerPlayerIds: darkHorses.map((d) => d.playerId),
      winnerNames: darkHorses.map((d) => d.name),
      metricValue: minVotes,
    };
  } else {
    mostUnexpectedWinner = { winnerPlayerIds: [], winnerNames: [], metricValue: 0 };
  }

  return [
    {
      code: 'MOST_VOTED_PERSON',
      title: 'Most Voted Person',
      description: 'Peraih total suara terbanyak sepanjang malam',
      ...mostVoted,
    },
    {
      code: 'THE_UNEXPECTED_ONE',
      title: 'The Unexpected One',
      description: 'Kuda hitam paling sering masuk nominasi suara',
      ...unexpectedOne,
    },
    {
      code: 'THE_PEOPLES_FAVORITE',
      title: "The People's Favorite",
      description: 'Juara kategori terbanyak pilihan teman-teman',
      ...peoplesFavorite,
    },
    {
      code: 'THE_MAIN_CHARACTER',
      title: 'The Main Character',
      description: 'Paling sering disebut di berbagai ronde',
      ...mainCharacter,
    },
    {
      code: 'CERTIFIED_LATE_PERSON',
      title: 'Certified Late Person',
      description: 'Duta besar "OTW padahal baru bangun"',
      ...certifiedLate,
    },
    {
      code: 'PROFESSIONAL_OVERTHINKER',
      title: 'Professional Overthinker',
      description: 'Paling misterius dan penuh plot twist',
      ...overthinker,
    },
    {
      code: 'SECRET_CELEBRITY',
      title: 'Secret Celebrity',
      description: 'Bintang paling siap viral di tahun 2027',
      ...secretCelebrity,
    },
    {
      code: 'MOST_UNEXPECTED_WINNER',
      title: 'Most Unexpected Winner',
      description: 'Pemenang kejutan dengan kemenangan paling unik',
      ...mostUnexpectedWinner,
    },
  ];
}
