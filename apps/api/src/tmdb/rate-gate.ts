/**
 * Caps requests to N per rolling second. Separate from concurrency limiting
 * (that's p-limit's job in tmdb-client.service.ts): concurrency bounds how
 * many requests are in flight at once, this bounds how many can *start*
 * within any one-second window — the two together are what
 * docs/05-SINCRONIZACAO-TMDB.md means by "p-limit com concorrência 10 e
 * teto de 20 req/s".
 */
export class RateGate {
  private readonly startTimes: number[] = [];

  constructor(private readonly maxPerSecond: number) {}

  async acquire(): Promise<void> {
    const now = Date.now();
    while (this.startTimes.length > 0 && now - this.startTimes[0]! >= 1000) {
      this.startTimes.shift();
    }

    if (this.startTimes.length >= this.maxPerSecond) {
      const oldest = this.startTimes[0]!;
      const waitMs = 1000 - (now - oldest) + 1;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      return this.acquire();
    }

    this.startTimes.push(Date.now());
  }
}
