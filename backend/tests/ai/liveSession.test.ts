import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LiveSession, type LiveBillingUpdate, type LiveSessionEndReason } from '../../src/services/ai/liveSession.js';

function setup(creditLimit = 10, maxDurationMs?: number) {
  let now = 0;
  let used = 0;
  let holdReservation: Promise<void> | undefined;
  const timers = new Map<() => void, number>();
  const charges: number[] = [];
  const refunds: number[] = [];
  const updates: LiveBillingUpdate[] = [];
  const ended: LiveSessionEndReason[] = [];
  const session = new LiveSession({
    userId: 'learner',
    creditLimit,
    maxDurationMs,
    repository: {
      async reserveCreditsAtomic(_userId, periodStart, limit, cost) {
        charges.push(cost);
        await holdReservation;
        const allowed = (used + cost) <= limit;
        if (allowed) used += cost;
        return { allowed, used, limit, remaining: limit - used, periodStart };
      },
      async refundCredits(_userId, _periodStart, cost) {
        refunds.push(cost);
        used -= cost;
      },
    },
    onBillingUpdate: update => updates.push(update),
    onEnd: reason => ended.push(reason),
    clock: {
      now: () => now,
      schedule(callback, delayMs) {
        timers.set(callback, now + delayMs);
        return () => { timers.delete(callback); };
      },
    },
  });

  function fireTimersAt(time: number) {
    now = time;
    for (const [callback, dueAt] of timers) {
      if (dueAt > now) continue;
      timers.delete(callback);
      callback();
    }
  }

  async function tick(time: number) {
    fireTimersAt(time);
    await new Promise<void>(resolve => setImmediate(resolve));
  }

  return {
    session, charges, refunds, updates, ended, timers, fireTimersAt, tick,
    moveClockTo(time: number) {
      now = time;
    },
    pauseReservations() {
      let resume!: () => void;
      holdReservation = new Promise<void>(resolve => { resume = resolve; });
      return resume;
    },
  };
}

test('screen toggles cap each minute separately and the next full minute bills at its active rate', async () => {
  const { session, charges, updates, tick } = setup();
  await Promise.all([session.start(), session.start()]);
  await tick(30_000);
  await Promise.all([session.setScreenSharing(true), session.setScreenSharing(true)]);
  await session.setScreenSharing(false);
  await session.setScreenSharing(true);
  assert.deepEqual(charges, [1, 1]);
  assert.equal(session.canForwardMedia(true), true);

  await tick(60_000);
  assert.deepEqual(charges, [1, 1, 2]);
  await session.setScreenSharing(false);
  await session.setScreenSharing(true);
  assert.deepEqual(charges, [1, 1, 2]);
  await session.setScreenSharing(false);
  await tick(120_000);
  assert.deepEqual(charges, [1, 1, 2, 1]);
  await session.setScreenSharing(true);
  assert.deepEqual(charges, [1, 1, 2, 1, 1]);
  assert.deepEqual(updates.at(-1), { creditsUsedInSession: 6, creditsRemaining: 4, currentRatePerMin: 2 });
  session.stop();
});

test('two silent minutes end the session before the next charge', async () => {
  const { session, charges, ended, timers, tick } = setup();
  assert.equal(await session.start(), true);
  await tick(60_000);
  assert.equal(session.canForwardMedia(), true);
  await tick(120_000);
  assert.deepEqual(charges, [1, 1]);
  assert.deepEqual(ended, ['idle']);
  assert.equal(session.recordActivity(), false);
  assert.equal(session.canForwardMedia(), false);
  assert.equal(timers.size, 0);
});

test('one remaining credit starts voice, then exhaustion stops the AI session at the next minute', async () => {
  const { session, charges, ended, tick } = setup(1, 45 * 60_000);
  assert.equal(await session.start(), true);
  assert.deepEqual(charges, [1]);
  await tick(60_000);
  assert.deepEqual(charges, [1, 1]);
  assert.deepEqual(ended, ['credits_exhausted']);
  assert.equal(session.canForwardMedia(), false);
});

test('only user activity extends the deadline, including while screen frames keep flowing', async () => {
  const { session, charges, ended, tick } = setup();
  await session.start();
  await session.setScreenSharing(true);
  await tick(35_000);
  assert.equal(session.recordActivity(), true);
  await tick(60_000);
  await session.setScreenSharing(true);
  await tick(120_000);
  assert.equal(session.canForwardMedia(true), true);
  await tick(155_000);
  assert.deepEqual(charges, [1, 1, 2, 2]);
  assert.deepEqual(ended, ['idle']);
});

test('a delayed timer and an input arriving after the idle deadline cannot restart billing', async () => {
  const { session, charges, ended, tick } = setup();
  await session.start();
  await tick(180_000);
  assert.equal(await session.setScreenSharing(true), false);
  assert.deepEqual(charges, [1]);
  assert.deepEqual(ended, ['idle']);
});

test('screen sharing at the boundary upgrades the new minute even before its timer fires', async () => {
  const { session, charges, moveClockTo, tick } = setup();
  await session.start();
  moveClockTo(60_000);
  assert.equal(await session.setScreenSharing(true), true);
  await tick(60_000);
  assert.deepEqual(charges, [1, 1, 1]);
  session.stop();
});

test('a stop entered before the boundary applies even while a top-up is being reserved', async () => {
  const { session, charges, tick, fireTimersAt, pauseReservations } = setup();
  await session.start();
  await tick(59_000);
  const resume = pauseReservations();
  const enable = session.setScreenSharing(true);
  const disable = session.setScreenSharing(false);
  assert.equal(session.canForwardMedia(true), false);
  fireTimersAt(60_000);
  assert.equal(session.canForwardMedia(), false);
  resume();
  await Promise.all([enable, disable]);
  await tick(60_000);
  assert.deepEqual(charges, [1, 1, 1]);
  assert.equal(session.canForwardMedia(), true);
  assert.equal(session.canForwardMedia(true), false);
  session.stop();
});

test('an unaffordable top-up closes the session without enabling screen media', async () => {
  const { session, charges, ended, updates } = setup(1);
  assert.equal(await session.start(), true);
  assert.equal(session.canForwardMedia(), true);
  assert.equal(await session.setScreenSharing(true), false);
  assert.equal(session.canForwardMedia(true), false);
  assert.deepEqual(charges, [1, 1]);
  assert.deepEqual(ended, ['credits_exhausted']);
  assert.equal(updates.at(-1)?.creditsUsedInSession, 1);
});

test('a reservation settling after idle expiry is refunded', async () => {
  const { session, charges, refunds, ended, tick, pauseReservations } = setup();
  await session.start();
  const resume = pauseReservations();
  await tick(60_000);
  await tick(120_000);
  assert.deepEqual(ended, ['idle']);
  resume();
  await tick(121_000);
  assert.deepEqual(charges, [1, 1]);
  assert.deepEqual(refunds, [1]);
});

test('the maximum duration takes precedence over the next minute charge', async () => {
  const { session, charges, ended, tick } = setup(10, 60_000);
  await session.start();
  await tick(60_000);
  assert.deepEqual(charges, [1]);
  assert.deepEqual(ended, ['time_limit']);
});
