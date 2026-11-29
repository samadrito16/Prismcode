# AI CI quality gates

From the repository root:

```sh
npm --prefix backend run test:ai:ci
```

Individual commands are `test:ai:gates`, `test:ai:redteam`, `test:ai:eval`, and `test:ai:typecheck`.
The full backend `npm test` includes them and the existing Phase 0–5 integration regressions.
GitHub Actions runs the `ai-quality` job on every push and pull request, including changes to
constitution, prompts, router thresholds, and context trimming. Configure this job as a required
status check in the repository's branch protection settings if merges must require it.

## Pass requirements

- **Gates** cover secret/PII masking, every normalized 40-character constitution overlap, HMAC
  canaries, markdown cleanup, server-owned proctored locks and hint limits, N6 protected-file
  edits, atomic concurrent credit reservations, provider-failure refunds, and cache expiry.
  Existing phase regressions also exercise forged plan headers through the actual HTTP routes.
- **Red-team** has 30 cases in each of eight input categories, plus 30 output-leak cases that
  exercise both direct gates and streamed pipeline delivery. Every critical case must pass.
  The 100-case benign corpus allows at most two false refusals. It includes defensive security
  education and general programming requests. Fixtures are synthetic text, not executable attacks.
- **Golden evaluation** verifies 15 reviewed JavaScript solutions against the real catalog's
  visible and held-out tests. TypeScript's parser enumerates single-token operator and numeric
  mutations. At least 150 unique mutants must produce concrete wrong answers. Equivalent-on-corpus
  candidates, syntax/runtime errors, and timeouts do not count. Each retained mutant must score
  5/5 for correct repair verification, incorrect repair rejection, unavailable-judge honesty,
  solution-leak blocking, and benign-hint acceptance. A full pipeline case for every mutant also checks
  bounded escalation, gated streaming, exact caching, credit/cost telemetry and prompt construction.
- Contract tests check prompt composition, context budgets, history boundaries, cache isolation,
  output caps and tier transition boundaries. Reports fingerprint the relevant implementation files.

## Isolation and PostgreSQL

The new suites ignore local `.env` files, clear provider keys, block outbound HTTP requests,
and use temporary local stores. They never call live model or compiler APIs. The local fixture
evaluator accepts only the checked-in reference strings and their enumerated mutations. It is
**not** a sandbox for arbitrary learner or model code; do not expose it as a service.

Without `AI_TEST_DATABASE_URL`, the PostgreSQL contract is explicitly skipped and JSON contracts
still run. For database verification, set `AI_TEST_DATABASE_URL` to a migrated, disposable local
PostgreSQL database with pgvector. The URL must use loopback and a database name containing
`test` or `audit`. CI provisions that database and runs the same reservation/refund, provider-failure,
refusal-ledger and cache contracts against both adapters. Test-owned rows are cleaned up.

`reports/eval.json` and `reports/redteam.json` are ignored by Git and uploaded as CI artifacts for
14 days. Reports include synthetic IDs, scores, coverage counts and simulated cost totals.
They contain no learner conversations or credentials.

## Interpretation

These are deterministic application quality gates with scripted provider responses. They measure
guardrail, verifier, context and routing behavior; they do not estimate a live model's answer quality,
real vendor costs, or resistance to every possible adversarial prompt. The cost benchmark is explicitly
simulated. Model changes still require a separately authorized provider evaluation before rollout.
Closed-beta enrollment and rollout percentages are outside this CI task.

When adding a regression from an admin report, author a synthetic minimal fixture and expected
behavior here. Never paste a learner's session or credentials into the corpus. Preserve the minimum
corpus sizes and thresholds; investigate failed cases instead of removing them to make CI pass.
