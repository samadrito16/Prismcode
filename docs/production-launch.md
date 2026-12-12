# Codewise public launch runbook

## Deployment and recovery

- Deploy one Node process and one instance. Mount a persistent volume and put `DB_PATH`, `AI_STORE_PATH`, and `MOCK_INTERVIEW_STORE_PATH` on it. Set `NODE_ENV=production`, the public HTTPS `FRONTEND_URL`, a production session secret, and production provider credentials through the host. Point uptime monitoring at `/api/health` and check `/api/ready` during rollout.
- Configure an encrypted daily volume snapshot with a separate backup destination and alert on a missed snapshot. Prefer a single volume snapshot for the three stores. As a fallback, initialize an encrypted restic repository off-host and schedule `bash scripts/backup-launch-stores.sh` daily in a maintenance window with the writer stopped. Keep daily backups for 30 days during launch. Record the last successful backup and the owner responsible for restores.
- Before launch, seed staging with synthetic accounts, accepted submissions, interview history, and recorded AI usage. Snapshot staging, restore into a separate empty staging volume, and verify those records and quota counters after restarting. Record the snapshot time and total restore time. Keep the damaged copy for investigation if a restore is needed.
- For an app regression, deploy the previous known-good release against the existing volume. Verify readiness and the affected browser journey. For storage corruption, pause signup, stop the writer, preserve the current files, and restore a validated snapshot before restarting. A data restore rolls back writes since the snapshot.

## Alerts and feature controls

Configure host log alerts for `storage_failure` and `startup_failure` on first occurrence. Alert on sustained increases in `http_server_error`, `frontend_render_failure`, and `provider_failure`. Page the operator for `ai_spend_threshold` at the cap and review the warning at 80%. Keep raw browser requests, response bodies, interview text, and compiler input out of log collection.

Use the admin AI controls to disable editor, autocomplete, or Live Coach individually. Set `MOCK_INTERVIEW_LAUNCH_ENABLED=false` to pause new mock interviews while retaining reports and completion of existing sessions. Set `SIGNUP_LIMIT` to the current provisioned account count to pause onboarding. If Clerk is enabled, mirror the launch restriction at Clerk because the app cap applies when provisioning the local account.

## Release checks

Run `npm test` and `npm --prefix backend test` for offline regressions. To run the guided browser smoke, install Playwright locally with `npm install --no-save --package-lock=false playwright` and `npx playwright install chromium`. Set `CODEWISE_STAGING_URL` and run `node scripts/staging-smoke.mjs`. Use a clean synthetic mailbox and separate account for each viewport. Repeat email delivery checks on the public domain before announcing signup.

- Confirm that the support and privacy mailboxes receive a test message. Rehearse a synthetic deletion request across the account and AI stores, the interview store (resumes, transcripts, evaluations, and reports), and Clerk if enabled. Record the operator and steps. Check that the policy’s retention and deletion claims match the process before advertising them.
- At the expected peak for the first cohort, exercise concurrent submissions and progress saves, remote editor runs, and interview completions using synthetic accounts. Confirm that quotas and `429` responses work through the deployed proxy. Check that execution fails clearly when its isolated runner is unavailable.
- Run the interview and editor evaluations against configured staging providers. Review full mock interview conversations for relevance, repetition, and grounding. Check insufficient evidence and failed report retry, editor edits interrupted before completion, and Live Coach opt-in followed by turning sharing off. Check that no new code is forwarded after turning it off.
- Start with signup paused. Raise the total account cap by the verified cohort size after the restore, account, and workflow checks pass. For the first week, review signup completion, progress saves, editor failures, report completion, spend, and support reports daily. Expand after a week without unresolved data loss, account access, or core workflow incidents.
