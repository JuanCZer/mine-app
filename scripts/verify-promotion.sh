#!/usr/bin/env bash
# Independent precondition immediately before using the server's Compose configuration.
set -euo pipefail
[[ "${VERIFY_RESULT:-}" == success && "${GITHUB_REF:-}" == refs/heads/main ]] || exit 1
[[ "${GITHUB_EVENT_NAME:-}" == push || ( "${GITHUB_EVENT_NAME:-}" == workflow_dispatch && "${MODE:-}" == deploy ) ]] || exit 1
[[ "${GITHUB_SHA:-}" =~ ^[0-9a-f]{40}$ && "${VERIFIED_GRAPH:-}" =~ ^[0-9a-f]{64}$ ]] || exit 1
[[ "${VERIFIED_COMMIT:-}" == "$GITHUB_SHA" && "${1:-}" == "$GITHUB_SHA" ]] || exit 1
