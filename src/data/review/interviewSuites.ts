import type { ReviewTestSuite } from '../../types/review';

export const INTERVIEW_REVIEW_SUITES: Record<string, ReviewTestSuite> = {
  'rev-21': {
    scenarioId: 'rev-21',
    executionMode: 'client_js',
    runtimeLanguage: 'javascript',
    testCases: [
      {"id":"t1","title":"Preserves explicit zero","description":"Preserves explicit zero."},
      {"id":"t2","title":"Preserves explicit false","description":"Preserves explicit false."},
      {"id":"t3","title":"Fills missing preferences","description":"Fills missing preferences.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tests = [
    async api => {
      return api.importSettings({ reminderLimit: 0 }).reminderLimit === 0;
    },
    async api => {
      return api.importSettings({ notifications: false }).notifications === false;
    },
    async api => {
      return same(api.importSettings({}), { reminderLimit: 5, notifications: true });
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./importSettings.js"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'importSettings.js', content: `const defaults = require('./defaults').defaults;

function importSettings(input) {
  return {
    reminderLimit: input.reminderLimit ?? defaults.reminderLimit,
    notifications: input.notifications ?? defaults.notifications,
  };
}

module.exports = { importSettings };
` }],
  },

  'rev-22': {
    scenarioId: 'rev-22',
    executionMode: 'backend_container',
    runtimeLanguage: 'python',
    testCases: [
      {"id":"t1","title":"Visits a short page's successor","description":"Visits a short page's successor."},
      {"id":"t2","title":"Continues after an empty page","description":"Continues after an empty page."},
      {"id":"t3","title":"Handles an empty export","description":"Handles an empty export.","isRegressionCheck":true},
    ],
    harnessCode: `SERVER_SIDE_HARNESS`,
    solutionFiles: [{ filename: 'exporter.py', content: `from rows import copy_rows

def export_rows(fetch_page):
    cursor = None
    rows = []
    while True:
        page = fetch_page(cursor)
        rows.extend(copy_rows(page))
        cursor = page["next_cursor"]
        if not cursor:
            return rows
` }],
  },

  'rev-23': {
    scenarioId: 'rev-23',
    executionMode: 'client_js',
    runtimeLanguage: 'typescript',
    testCases: [
      {"id":"t1","title":"Ignores an older response","description":"Ignores an older response."},
      {"id":"t2","title":"Distinguishes repeated queries","description":"Distinguishes repeated queries."},
      {"id":"t3","title":"Normalizes and renders a single search","description":"Normalizes and renders a single search.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
  }
  const tests = [
    async api => {
      const first = deferred(), second = deferred(), shown = [];
      const search = api.createSearch(q => q === "a" ? first.promise : second.promise, rows => shown.push(rows));
      const a = search("a"), b = search("b");
      second.resolve(["B"]); await b;
      first.resolve(["A"]); await a;
      return same(shown, [["B"]]);
    },
    async api => {
      const first = deferred(), second = deferred(), shown = [];
      const requests = [first, second];
      const search = api.createSearch(() => requests.shift().promise, rows => shown.push(rows));
      const a = search("same"), b = search("same");
      second.resolve(["new"]); await b;
      first.resolve(["old"]); await a;
      return same(shown, [["new"]]);
    },
    async api => {
      const shown = [];
      await api.createSearch(async q => [q], rows => shown.push(rows))("  ABC ");
      return same(shown, [["abc"]]);
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./search.ts"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'search.ts', content: `const { normalizeQuery } = require('./query');

function createSearch(fetchResults: Function, render: Function) {
  let latest = 0;
  return async function search(query) {
    const request = ++latest;
    const results = await fetchResults(normalizeQuery(query));
    if (request === latest) render(results);
  };
}

module.exports = { createSearch };
` }],
  },

  'rev-24': {
    scenarioId: 'rev-24',
    executionMode: 'client_js',
    runtimeLanguage: 'javascript',
    testCases: [
      {"id":"t1","title":"Shares one delivery for concurrent duplicates","description":"Shares one delivery for concurrent duplicates."},
      {"id":"t2","title":"Retries a failed shared delivery","description":"Retries a failed shared delivery."},
      {"id":"t3","title":"Delivers distinct events for the same order","description":"Delivers distinct events for the same order.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
  }
  const tests = [
    async api => {
      const gate = deferred(), sent = [];
      const process = api.createProcessor(receipt => { sent.push(receipt); return gate.promise; });
      const event = { id: "e", orderId: "o" };
      const one = process(event), two = process(event);
      gate.resolve();
      const receipts = await Promise.all([one, two]);
      await process(event);
      return sent.length === 1 && same(receipts, [sent[0], sent[0]]);
    },
    async api => {
      let calls = 0;
      const process = api.createProcessor(async () => { if (++calls === 1) throw Error("temporary"); });
      const event = { id: "e", orderId: "o" };
      const results = await Promise.allSettled([process(event), process(event)]);
      await process(event);
      return calls === 2 && results.every(result => result.status === "rejected");
    },
    async api => {
      const sent = [];
      const process = api.createProcessor(async receipt => { sent.push(receipt.eventId); });
      await Promise.all([process({id:"a",orderId:"o"}),process({id:"b",orderId:"o"})]);
      return same(sent.sort(), ["a", "b"]);
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./receipts.js"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'receipts.js', content: `const { receiptFor } = require('./receipt');

function createProcessor(send) {
  const deliveries = new Map();
  return async function process(event) {
    if (!deliveries.has(event.id)) {
      const receipt = receiptFor(event);
      const delivery = Promise.resolve().then(() => send(receipt)).then(() => receipt).catch(error => {
        deliveries.delete(event.id);
        throw error;
      });
      deliveries.set(event.id, delivery);
    }
    return deliveries.get(event.id);
  };
}

module.exports = { createProcessor };
` }],
  },

  'rev-25': {
    scenarioId: 'rev-25',
    executionMode: 'client_js',
    runtimeLanguage: 'typescript',
    testCases: [
      {"id":"t1","title":"Omits synthetic private fields","description":"Omits synthetic private fields."},
      {"id":"t2","title":"Omits newly introduced metadata","description":"Omits newly introduced metadata."},
      {"id":"t3","title":"Keeps request and public error details","description":"Keeps request and public error details.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tests = [
    async api => {
      const record = api.formatDiagnostic("r1", 400, { code:"INVALID", message:"Invalid input", formDraft:"synthetic", detail:{ privateNote:"fixture" } });
      return same(Object.keys(record.error).sort(), ["code","message"]);
    },
    async api => {
      const record = api.formatDiagnostic("r2", 400, { code:"INVALID", message:"Invalid input", internalContext:["fixture"] });
      return same(Object.keys(record.error).sort(), ["code","message"]);
    },
    async api => {
      return same(api.formatDiagnostic("r3", 503, {code:"BUSY",message:"Try later"}), {requestId:"r3",status:503,error:{code:"BUSY",message:"Try later"}});
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./diagnostic.ts"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'diagnostic.ts', content: `const { summarize } = require('./publicError');

function formatDiagnostic(requestId: string, status: number, error: Record<string, unknown>) {
  return { requestId, status, error: summarize(error) };
}

module.exports = { formatDiagnostic };
` }],
  },

  'rev-26': {
    scenarioId: 'rev-26',
    executionMode: 'backend_container',
    runtimeLanguage: 'python',
    testCases: [
      {"id":"t1","title":"Uses the learner's day near UTC midnight","description":"Uses the learner's day near UTC midnight."},
      {"id":"t2","title":"Respects the daylight saving offset","description":"Respects the daylight saving offset."},
      {"id":"t3","title":"Still handles UTC schedules","description":"Still handles UTC schedules.","isRegressionCheck":true},
    ],
    harnessCode: `SERVER_SIDE_HARNESS`,
    solutionFiles: [{ filename: 'schedule.py', content: `from datetime import date
from clock import local_day

def due_today(instant, timezone_name, scheduled_day):
    return local_day(instant, timezone_name) == date.fromisoformat(scheduled_day)
` }],
  },

  'rev-27': {
    scenarioId: 'rev-27',
    executionMode: 'client_js',
    runtimeLanguage: 'typescript',
    testCases: [
      {"id":"t1","title":"Recovers after a temporary response","description":"Recovers after a temporary response."},
      {"id":"t2","title":"Stops at the configured limit","description":"Stops at the configured limit."},
      {"id":"t3","title":"Stops immediately after invalid input","description":"Stops immediately after invalid input.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tests = [
    async api => {
      const responses = [{status:503},{status:429},{status:200}];
      const result = await api.upload(async () => responses.shift(), 3);
      return result.status === 200 && responses.length === 0;
    },
    async api => {
      let calls = 0;
      const result = await api.upload(async () => { calls++; return {status:503}; }, 2);
      return calls === 2 && result.status === 503;
    },
    async api => {
      let calls = 0;
      const result = await api.upload(async () => { calls++; return {status:400}; }, 3);
      return calls === 1 && result.status === 400;
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./upload.ts"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'upload.ts', content: `const { isTemporary } = require('./status');

async function upload(send: Function, maxAttempts: number) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const response = await send();
    if (!isTemporary(response.status) || attempt === maxAttempts) return response;
  }
}

module.exports = { upload };
` }],
  },

  'rev-28': {
    scenarioId: 'rev-28',
    executionMode: 'backend_container',
    runtimeLanguage: 'python',
    testCases: [
      {"id":"t1","title":"Keeps lookups bounded for many distinct customers","description":"Keeps lookups bounded for many distinct customers."},
      {"id":"t2","title":"Handles missing customers and preserves order","description":"Handles missing customers and preserves order.","isRegressionCheck":true},
      {"id":"t3","title":"Preserves the first match for repeated IDs","description":"Preserves the first match for repeated IDs.","isRegressionCheck":true},
    ],
    harnessCode: `SERVER_SIDE_HARNESS`,
    solutionFiles: [{ filename: 'report.py', content: `from row import report_row

def build_report(customers, orders):
    by_id = {}
    for customer in customers:
        by_id.setdefault(customer["id"], customer)
    return [report_row(order, by_id.get(order["customer_id"])) for order in orders]
` }],
  },

  'rev-29': {
    scenarioId: 'rev-29',
    executionMode: 'client_js',
    runtimeLanguage: 'javascript',
    testCases: [
      {"id":"t1","title":"Shares a single rebuild after expiry","description":"Shares a single rebuild after expiry."},
      {"id":"t2","title":"Retries after a failed shared rebuild","description":"Retries after a failed shared rebuild."},
      {"id":"t3","title":"Separates pending keys and reuses fresh entries","description":"Separates pending keys and reuses fresh entries.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
  }
  const tests = [
    async api => {
      let time = 0, calls = 0;
      const gate = deferred();
      const get = api.createCache(() => ++calls === 1 ? "initial" : gate.promise, () => time, 10);
      await get("a"); time = 10;
      const reads = Array.from({length:12}, () => get("a"));
      gate.resolve("fresh");
      return same(await Promise.all(reads), Array(12).fill("fresh")) && calls === 2;
    },
    async api => {
      let calls = 0;
      const get = api.createCache(async () => { if (++calls === 1) throw Error("temporary"); return "ok"; }, () => 0, 10);
      const failed = await Promise.allSettled([get("a"), get("a")]);
      return failed.every(x => x.status === "rejected") && await get("a") === "ok" && calls === 2;
    },
    async api => {
      const calls = [];
      const get = api.createCache(async key => { calls.push(key); return key; }, () => 0, 10);
      const pair = await Promise.all([get("a"), get("b")]);
      return same(pair, ["a", "b"]) && await get("a") === "a" && same(calls, ["a", "b"]);
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./cache.js"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'cache.js', content: `const { fresh } = require('./expiry');

function createCache(load, now, ttlMs) {
  const entries = new Map();
  const pending = new Map();
  return async function get(key) {
    const entry = entries.get(key);
    if (fresh(entry, now(), ttlMs)) return entry.value;
    if (!pending.has(key)) {
      const rebuild = Promise.resolve().then(() => load(key)).then(value => {
        entries.set(key, { value, savedAt: now() });
        return value;
      }).finally(() => pending.delete(key));
      pending.set(key, rebuild);
    }
    return pending.get(key);
  };
}

module.exports = { createCache };
` }],
  },

  'rev-30': {
    scenarioId: 'rev-30',
    executionMode: 'client_js',
    runtimeLanguage: 'typescript',
    testCases: [
      {"id":"t1","title":"Keeps the newest version after a late event","description":"Keeps the newest version after a late event."},
      {"id":"t2","title":"Ignores a duplicate version without publishing","description":"Ignores a duplicate version without publishing."},
      {"id":"t3","title":"Accepts newer updates and versions from another shipment","description":"Accepts newer updates and versions from another shipment.","isRegressionCheck":true},
    ],
    harnessCode: `async function runTests(ctx) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tests = [
    async api => {
      const changes = [];
      const tracker = api.createTracker(x => changes.push(x.status));
      tracker.apply({id:"a",version:2,status:"delivered"});
      tracker.apply({id:"a",version:1,status:"packed"});
      return tracker.get("a").status === "delivered" && same(changes, ["delivered"]);
    },
    async api => {
      const changes = [];
      const tracker = api.createTracker(x => changes.push(x.status));
      tracker.apply({id:"a",version:2,status:"delivered"});
      tracker.apply({id:"a",version:2,status:"unexpected"});
      return tracker.get("a").status === "delivered" && same(changes, ["delivered"]);
    },
    async api => {
      const changes = [];
      const tracker = api.createTracker(x => changes.push(x.version));
      tracker.apply({id:"a",version:7,status:"packed"});
      tracker.apply({id:"b",version:1,status:"packed"});
      tracker.apply({id:"a",version:8,status:"delivered"});
      return tracker.get("b").version === 1 && same(changes, [7, 1, 8]);
    },
  ];
  const results = [];
  for (const [index, test] of tests.entries()) {
    const testId = "t" + (index + 1);
    ctx.resetModules();
    try {
      const passed = await test(ctx.require("./tracker.ts"));
      results.push({ testId, passed, expected: "Behavior matches the test contract", actual: passed ? "Matched" : "Mismatch" });
    } catch (error) {
      results.push({ testId, passed: false, error: String(error) });
    }
  }
  return results;
}`,
    solutionFiles: [{ filename: 'tracker.ts', content: `const { snapshot } = require('./shipment');

function createTracker(publish: Function) {
  const shipments = new Map();
  return {
    apply(event) {
      const next = snapshot(event);
      const current = shipments.get(next.id);
      if (current && next.version <= current.version) return;
      shipments.set(next.id, next);
      publish(next);
    },
    get(id) { return shipments.get(id); },
  };
}

module.exports = { createTracker };
` }],
  },
};
