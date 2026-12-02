import { currentBillingPeriodStart, type AiRepository } from './repository.js';

const MINUTE_MS = 60_000;
const IDLE_TIMEOUT_MS = 2 * MINUTE_MS;
export const VOICE_RATE = 1;
export const SCREEN_RATE = 2;

export type LiveSessionEndReason = 'idle' | 'time_limit' | 'credits_exhausted' | 'billing_error' | 'disconnected';

export interface LiveBillingUpdate {
  creditsUsedInSession: number;
  creditsRemaining: number;
  currentRatePerMin: typeof VOICE_RATE | typeof SCREEN_RATE;
}

interface LiveSessionClock {
  now(): number;
  schedule(callback: () => void, delayMs: number): () => void;
}

const systemClock: LiveSessionClock = {
  now: () => performance.now(),
  schedule(callback, delayMs) {
    const timer = setTimeout(callback, delayMs).unref();
    return () => clearTimeout(timer);
  },
};

interface LiveSessionOptions {
  repository: Pick<AiRepository, 'reserveCreditsAtomic' | 'refundCredits'>;
  userId: string;
  creditLimit: number;
  maxDurationMs?: number;
  onBillingUpdate(update: LiveBillingUpdate): void;
  onEnd(reason: LiveSessionEndReason): void;
  clock?: LiveSessionClock;
}

/** Server-side lifetime and credit meter for one authorized, voice-first Live session. */
export class LiveSession {
  private readonly clock: LiveSessionClock;
  private pending = Promise.resolve();
  private startedAt: number | undefined;
  private idleAt = Infinity;
  private expiresAt = Infinity;
  private ended = false;
  private screenActive = false;
  private requestedScreenActive = false;
  private paidMinute = 0;
  private paidRate: LiveBillingUpdate['currentRatePerMin'] = VOICE_RATE;
  private creditsUsedInSession = 0;
  private creditsRemaining = 0;
  private cancelIdleTimer?: () => void;
  private cancelMinuteTimer?: () => void;

  constructor(private readonly options: LiveSessionOptions) {
    this.clock = options.clock ?? systemClock;
  }

  /** Start after the transport and provider are ready. Repeated starts share the same paid window. */
  start(): Promise<boolean> {
    return this.serialize(async () => {
      if (!this.isOpen()) return false;
      if (this.startedAt !== undefined) return true;
      if (!(await this.reserve(VOICE_RATE))) return false;

      this.startedAt = this.clock.now();
      this.expiresAt = this.startedAt + (this.options.maxDurationMs ?? Infinity);
      this.recordActivity();
      this.scheduleMinute(this.startedAt + MINUTE_MS);
      this.publishBilling();
      return this.isOpen();
    });
  }

  /** Call for verified user speech or accepted user input. Silent audio, frames and pings don't count. */
  recordActivity(): boolean {
    if (this.startedAt === undefined || !this.isOpen()) return false;
    this.idleAt = this.clock.now() + IDLE_TIMEOUT_MS;
    // Let the existing timer recheck the deadline instead of replacing it on every utterance.
    if (!this.cancelIdleTimer) this.scheduleIdleCheck();
    return true;
  }

  setScreenSharing(active: boolean): Promise<boolean> {
    if (this.startedAt === undefined || !this.isOpen()) return Promise.resolve(false);
    const requestedAt = this.clock.now();
    if (active !== this.requestedScreenActive) {
      this.requestedScreenActive = active;
      this.recordActivity();
    }
    return this.serialize(async () => {
      // Bill any boundary already reached using the sharing state at that boundary.
      if (!(await this.advanceMinutes(requestedAt)) || !this.isOpen()) return false;
      if (active === this.screenActive) return true;

      if (active && this.paidRate === VOICE_RATE) {
        if (!(await this.reserve(SCREEN_RATE - VOICE_RATE))) return false;
        this.paidRate = SCREEN_RATE;
      }
      this.screenActive = active;
      this.publishBilling();
      return this.isOpen();
    });
  }

  /** Gate media on the current window while the next reservation or a screen top-up is pending. */
  canForwardMedia(screen = false): boolean {
    return this.startedAt !== undefined
      && this.isOpen()
      && this.clock.now() < this.startedAt + (this.paidMinute + 1) * MINUTE_MS
      && (!screen || (this.screenActive && this.requestedScreenActive));
  }

  stop(reason: LiveSessionEndReason = 'disconnected'): void {
    if (this.ended) return;
    this.ended = true;
    this.cancelIdleTimer?.();
    this.cancelMinuteTimer?.();
    this.options.onEnd(reason);
  }

  private isOpen(): boolean {
    if (!this.ended) {
      const now = this.clock.now();
      if (now >= Math.min(this.idleAt, this.expiresAt)) {
        this.stop(this.idleAt <= this.expiresAt ? 'idle' : 'time_limit');
      }
    }
    return !this.ended;
  }

  private scheduleIdleCheck(): void {
    this.cancelIdleTimer = this.clock.schedule(() => {
      this.cancelIdleTimer = undefined;
      if (this.isOpen()) this.scheduleIdleCheck();
    }, Math.min(this.idleAt, this.expiresAt) - this.clock.now());
  }

  private scheduleMinute(dueAt: number): void {
    this.cancelMinuteTimer = this.clock.schedule(() => {
      this.cancelMinuteTimer = undefined;
      const tickAt = this.clock.now();
      void this.serialize(async () => {
        if (this.startedAt === undefined || !(await this.advanceMinutes(tickAt)) || !this.isOpen()) return false;
        this.scheduleMinute(this.startedAt + (this.paidMinute + 1) * MINUTE_MS);
        return true;
      }).catch(() => {
        // serialize has already ended the session and cleared its timers.
      });
    }, Math.max(0, dueAt - this.clock.now()));
  }

  private async advanceMinutes(at: number): Promise<boolean> {
    if (!this.isOpen() || this.startedAt === undefined) return false;
    while (at >= this.startedAt + (this.paidMinute + 1) * MINUTE_MS) {
      const rate = this.screenActive ? SCREEN_RATE : VOICE_RATE;
      if (!(await this.reserve(rate))) return false;
      this.paidMinute += 1;
      this.paidRate = rate;
      this.publishBilling();
      if (!this.isOpen()) return false;
    }
    return true;
  }

  private async reserve(cost: number): Promise<boolean> {
    if (!this.isOpen()) return false;
    const { repository, userId, creditLimit } = this.options;
    const periodStart = currentBillingPeriodStart();
    const reservation = await repository.reserveCreditsAtomic(userId, periodStart, creditLimit, cost);
    if (!this.isOpen()) {
      // The transport closed before this reservation could unlock any media.
      if (reservation.allowed) await repository.refundCredits(userId, periodStart, cost);
      return false;
    }
    if (!reservation.allowed) {
      this.stop('credits_exhausted');
      return false;
    }
    this.creditsUsedInSession += cost;
    this.creditsRemaining = reservation.remaining;
    return true;
  }

  private publishBilling(): void {
    this.options.onBillingUpdate({
      creditsUsedInSession: this.creditsUsedInSession,
      creditsRemaining: this.creditsRemaining,
      currentRatePerMin: this.screenActive ? SCREEN_RATE : VOICE_RATE,
    });
  }

  private serialize(operation: () => Promise<boolean>): Promise<boolean> {
    const result = this.pending.then(operation).catch(error => {
      this.stop('billing_error');
      throw error;
    });
    this.pending = result.then(() => {}, () => {});
    return result;
  }
}
