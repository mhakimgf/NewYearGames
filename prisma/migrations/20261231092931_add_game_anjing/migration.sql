-- CreateEnum
CREATE TYPE "GameType" AS ENUM ('SI_PALING', 'GAME_ANJING');

-- CreateEnum
CREATE TYPE "AnjingRoundStatus" AS ENUM ('WRITING_QUESTION', 'WAITING_ANSWER', 'CHALLENGE_OPEN', 'SUIT_DUEL', 'ENDED_SECRET', 'ENDED_REVEALED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "SuitChoice" AS ENUM ('BATU', 'GUNTING', 'KERTAS');

-- CreateEnum
CREATE TYPE "SuitOutcome" AS ENUM ('DRAW', 'ANSWERER_WON', 'CHALLENGER_WON');

-- CreateEnum
CREATE TYPE "ChallengeRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "GameSession" ADD COLUMN     "gameType" "GameType" NOT NULL DEFAULT 'SI_PALING';

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "gameType" "GameType" NOT NULL DEFAULT 'SI_PALING';

-- CreateTable
CREATE TABLE "AnjingRound" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "roundNumber" INTEGER NOT NULL,
    "status" "AnjingRoundStatus" NOT NULL DEFAULT 'WRITING_QUESTION',
    "askerPlayerId" TEXT NOT NULL,
    "answererPlayerId" TEXT,
    "questionText" TEXT,
    "answerTargetPlayerId" TEXT,
    "challengerPlayerId" TEXT,
    "suitAttempt" INTEGER NOT NULL DEFAULT 1,
    "challengerSuitChoice" "SuitChoice",
    "answererSuitChoice" "SuitChoice",
    "lastChallengerChoice" "SuitChoice",
    "lastAnswererChoice" "SuitChoice",
    "lastSuitOutcome" "SuitOutcome",
    "questionRevealed" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "AnjingRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnjingChallengeRequest" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "requesterPlayerId" TEXT NOT NULL,
    "status" "ChallengeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnjingChallengeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AnjingRound_sessionId_status_idx" ON "AnjingRound"("sessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnjingRound_sessionId_roundNumber_key" ON "AnjingRound"("sessionId", "roundNumber");

-- CreateIndex
CREATE INDEX "AnjingChallengeRequest_roundId_status_idx" ON "AnjingChallengeRequest"("roundId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnjingChallengeRequest_roundId_requesterPlayerId_key" ON "AnjingChallengeRequest"("roundId", "requesterPlayerId");

-- AddForeignKey
ALTER TABLE "AnjingRound" ADD CONSTRAINT "AnjingRound_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "GameSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnjingChallengeRequest" ADD CONSTRAINT "AnjingChallengeRequest_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "AnjingRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;
