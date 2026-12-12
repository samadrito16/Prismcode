# AI CI quality gates

From the repository root:

```sh
npm --prefix backend run test:ai:ci
```

Individual commands are `test:ai:gates`, `test:ai:redteam`, `test:ai:eval`, `test:ai:interview-eval`, and `test:ai:typecheck`.
The full backend `npm test` includes them and the existing Phase 0–5 integration regressions.
GitHub Actions runs the `ai-quality` job on every push and pull request, including changes to
constitution, prompts, router thresholds, and context trimming. Configure this job as a required
status check in the repository's branch protection settings if merges must require it.

## Mock-interview evaluation

The mock-interview corpus contains exactly 50 fixed answer examples with reviewer-set expected
scores for relevance, structure, specificity, and clarity. CI checks all 50 against the scoring
prompt contract on every push and pull request. It also checks the interviewer judge contract and
12 synthetic interviewer-turn cases. The judge checks whether each turn sounds like a real
interviewer, repeats a previous turn, and accurately references the supplied resume.

When `GEMINI_API_KEY` or `ANTHROPIC_API_KEY` is available to the `ai-quality` workflow, CI also
runs the full corpus against the configured live provider. Score dimensions must be within one
point of the expected score, with valid transcript evidence; interviewer-judge results must match
the expected realism, repetition, and resume-grounding checks. The synthetic live report is
uploaded with the other AI reports. Prompt or model changes should not be promoted if this run
fails.

With a Gemini key, the full run also opens two synthetic Gemini Live sessions. One uses a
backend project resume and one uses an HR format without a resume. Each uses the production
question guide and live interviewer prompt. The harness sends three scripted candidate answers
as typed input and captures the opening and three replies from the live output transcript.
This covers conversation generation with typed input. Microphone capture, speech recognition,
and the browser relay are outside the harness.

Every generated turn must be grounded, relevant, concise, natural, and non-repetitive. Each session
must include at least one follow-up that uses a specific detail or gap in the preceding answer.
The report includes the synthetic transcripts and per-turn verdicts. A generation or judging
error marks the run incomplete. An Anthropic-only run records that the generated sessions were
skipped because the live interviewer requires Gemini.

To run the model-backed evaluation locally after changing interview prompts, model selection, or
routing, configure a provider key and run:

```sh
npm --prefix backend run eval:ai:interview-live
```

To rerun only the interviewer-turn judge corpus after changing its checks, use:

```sh
npm --prefix backend run eval:ai:interview-live -- --judge-only
```

To rerun only the generated sessions, set `GEMINI_API_KEY` and use:

```sh
npm --prefix backend run eval:ai:interview-live -- --sessions-only
```

The full run makes 62 fixed model-backed checks plus the generated-session calls when Gemini is
configured. Live runs can incur provider usage charges. The offline CI suite uses scripted responses.

## Interview feedback triage

Run this read-only command from the repository root on a machine with operator access to the
interview store:

```sh
npm --prefix backend run triage:ai:interview-feedback -- "/absolute/path/to/mock_interviews.json"
```

The command also accepts `MOCK_INTERVIEW_STORE_PATH` from the shell. It prints counts of affected
sessions using the current saved reactions. A session can count once per category. A category
returns `null` until at least five distinct users contribute to it. The output contains only
counts and the threshold.

- **Suspected unsupported claims** counts realism flags on evaluative summaries, strengths,
  and gaps or areas for improvement. Treat these flags as leads for grounding checks.
- **Unrealistic questions** counts realism flags on questions.
- **Unhelpful coaching** counts thumbs-down on report feedback items.

During quality review, use recurring categories to prioritize synthetic reproductions for the
interview evaluation corpus. For example, use a synthetic transcript to test whether a summary
attributes an experience to a candidate who never mentioned it.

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

The offline gates use scripted provider responses and measure application contracts; they do not
estimate live model answer quality or real vendor costs. The mock-interview live evaluation measures
the configured provider against the fixed corpora and, with Gemini credentials, measures
interviewer behavior across generated conversations.
Closed-beta enrollment and rollout percentages are outside this CI task.

When adding a regression from an admin report, author a synthetic minimal fixture and expected
behavior here. Never paste a learner's session or credentials into the corpus. Preserve the minimum
corpus sizes and thresholds; investigate failed cases instead of removing them to make CI pass.

## Standalone editor benchmark

From the repository root, run `npm --prefix backend run eval:ai:editor-live` with AI
enabled, a configured model provider, and `ONLINECOMPILER_API_KEY`. The benchmark
calls the production text agent and inline autocomplete with synthetic context and a
disposable learner and store. It applies the validated rewrites and inserts completions
at the cursor. The isolated compiler executes the resulting programs and the grader
compares stdout against the expected results. The generation case also checks the
requested run action and sample stdin.

The JSON summary includes a status for each edit or completion and exits nonzero if
any case fails or cannot run. Use `-- --reference` to validate the fixtures against
the isolated compiler without model calls. CI runs `test:ai:editor-eval` offline to
check the grader, fixture coverage, and trusted JavaScript reference programs.

The standalone editor keeps per-tab counters in Session Storage under
`codewise:editor-ai:`. Divide `suggestionAccepted` by `suggestionShown` for the
tab's observed acceptance rate. `verifiedRun` counts the first successful run with
no stderr of an unchanged text-agent rewrite. It measures whether the edit ran
successfully. The benchmark measures correctness against expected outputs. The
counters contain no code, prompts, outputs, or identifiers and are never transmitted.
