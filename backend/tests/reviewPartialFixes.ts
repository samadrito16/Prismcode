// Each edit turns the reference into a plausible but incomplete fix.
export const REVIEW_PARTIAL_FIXES: Record<string, { from: string; to: string }> = {
  'rev-21': { from: "input.notifications ?? defaults.notifications", to: "input.notifications || defaults.notifications" },
  'rev-22': { from: "if not cursor:", to: "if not page[\"items\"] or not cursor:" },
  'rev-23': {
    from: "let latest = 0;\n  return async function search(query) {\n    const request = ++latest;\n    const results = await fetchResults(normalizeQuery(query));\n    if (request === latest) render(results);",
    to: "let latestQuery;\n  return async function search(query) {\n    const normalized = normalizeQuery(query);\n    latestQuery = normalized;\n    const results = await fetchResults(normalized);\n    if (normalized === latestQuery) render(results);",
  },
  'rev-24': { from: "deliveries.delete(event.id);", to: "// Leave failed delivery cached." },
  'rev-25': { from: "error: summarize(error)", to: "error: { ...summarize(error), internalContext: error.internalContext }" },
  'rev-26': { from: "local_day(instant, timezone_name)", to: "((instant - __import__(\"datetime\").timedelta(hours=5)).date() if timezone_name == \"America/New_York\" else instant.date())" },
  'rev-27': { from: "attempt === maxAttempts", to: "attempt === maxAttempts + 1" },
  'rev-28': { from: "by_id.setdefault(customer[\"id\"], customer)", to: "by_id[customer[\"id\"]] = customer" },
  'rev-29': { from: ".finally(() => pending.delete(key))", to: ".then(value => { pending.delete(key); return value; })" },
  'rev-30': { from: "next.version <= current.version", to: "next.version < current.version" },
};
