import assert from 'node:assert/strict';
import { createInterface } from 'node:readline/promises';

const stagingUrl = process.env.CODEWISE_STAGING_URL;
assert(stagingUrl, 'Set CODEWISE_STAGING_URL to the staging deployment.');
const base = new URL(stagingUrl);
assert(base.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(base.hostname),
  'Microphone checks require HTTPS or localhost.');

for (const [route, status] of [['/api/health', 'ok'], ['/api/ready', 'ready']]) {
  const response = await fetch(new URL(route, base), { signal: AbortSignal.timeout(10_000) });
  assert.equal(response.status, 200, route);
  assert.equal((await response.json()).status, status, route);
  assert(response.headers.get('x-request-id'), `${route} must include a request ID`);
}

const { chromium } = await import('playwright');
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const browser = await chromium.launch({ headless: false });

async function confirm(instructions) {
  const answer = await terminal.question(`\n${instructions}\nType pass after confirming, or fail to end the run: `);
  assert.equal(answer.trim().toLowerCase(), 'pass', instructions);
}

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await page.goto(new URL('/register', base).href);
    await confirm('Using keyboard navigation and a synthetic test mailbox, register, verify the email, sign in, reset the password, and sign in with the new password.');
    await page.goto(new URL('/problems', base).href);
    await confirm('Solve and submit a practice problem. Reload the page and verify the result is saved.');
    await page.goto(new URL('/editor', base).href);
    await confirm('Run a small program successfully, introduce a compiler or runtime error, then undo the edit and rerun. Open Live Coach and check page sharing starts off.');
    await page.goto(new URL('/mock-interview', base).href);
    await confirm('Deny microphone access once, then allow access and retry. Complete a synthetic interview and reload its report. Check that follow-ups use the preceding answer and that scored feedback cites candidate evidence.');
    await context.close();
  }
  console.log('Desktop and narrow-screen staging smoke checks passed.');
} finally {
  terminal.close();
  await browser.close();
}
