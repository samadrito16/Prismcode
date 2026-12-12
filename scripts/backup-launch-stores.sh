#!/usr/bin/env bash
set -euo pipefail

# Run daily on the host of the single app instance with the encrypted restic
# repository and credentials provided by the host's scheduler.
: "${DB_PATH:?Set DB_PATH to the persistent account store}"
: "${AI_STORE_PATH:?Set AI_STORE_PATH to the persistent AI store}"
: "${MOCK_INTERVIEW_STORE_PATH:?Set MOCK_INTERVIEW_STORE_PATH to the persistent interview store}"

for store in "$DB_PATH" "$AI_STORE_PATH" "$MOCK_INTERVIEW_STORE_PATH"; do
  [[ -s "$store" ]] || { printf '%s\n' 'A launch store is missing or empty.' >&2; exit 1; }
done

restic backup --tag codewise-launch -- "$DB_PATH" "$AI_STORE_PATH" "$MOCK_INTERVIEW_STORE_PATH"
