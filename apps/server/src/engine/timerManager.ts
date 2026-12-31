export class TimerManager {
  private votingTimers = new Map<string, NodeJS.Timeout>();
  private revealTimers = new Map<string, NodeJS.Timeout>();

  scheduleVotingClose(
    roomCode: string,
    delayMs: number,
    onExpire: () => Promise<void>
  ): void {
    this.clearVotingTimer(roomCode);
    const safeDelay = Math.max(0, delayMs);
    const timer = setTimeout(() => {
      this.votingTimers.delete(roomCode);
      void onExpire().catch((err) => {
        console.error(`[TimerManager] Error closing voting for ${roomCode}:`, err);
      });
    }, safeDelay);
    this.votingTimers.set(roomCode, timer);
  }

  scheduleAutoReveal(
    roomCode: string,
    delayMs: number,
    onReveal: () => Promise<void>
  ): void {
    this.clearRevealTimer(roomCode);
    const safeDelay = Math.max(0, delayMs);
    const timer = setTimeout(() => {
      this.revealTimers.delete(roomCode);
      void onReveal().catch((err) => {
        console.error(`[TimerManager] Error revealing result for ${roomCode}:`, err);
      });
    }, safeDelay);
    this.revealTimers.set(roomCode, timer);
  }

  clearVotingTimer(roomCode: string): void {
    const existing = this.votingTimers.get(roomCode);
    if (existing) {
      clearTimeout(existing);
      this.votingTimers.delete(roomCode);
    }
  }

  clearRevealTimer(roomCode: string): void {
    const existing = this.revealTimers.get(roomCode);
    if (existing) {
      clearTimeout(existing);
      this.revealTimers.delete(roomCode);
    }
  }

  clearRoomTimers(roomCode: string): void {
    this.clearVotingTimer(roomCode);
    this.clearRevealTimer(roomCode);
  }
}
