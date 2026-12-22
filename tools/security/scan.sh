#!/usr/bin/env bash
# Leaked secrets and unsafe workflows (ADR-0029). The same here and in CI. Usage: tools/security/scan.sh
#
# Each program runs in Docker, without network and with the repository read-only: it can neither change it nor send it.
# They are pinned by digest, because a tag can be moved to something else.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 1

readonly GITLEAKS="ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f"
readonly ACTIONLINT="rhysd/actionlint:1.7.12@sha256:b1934ee5f1c509618f2508e6eb47ee0d3520686341fec936f3b79331f9315667"
readonly ZIZMOR="ghcr.io/zizmorcore/zizmor:1.33.1@sha256:ecd3ffe6158de1322e05a044ed43749bee12b1dccb7e1a7859bc6ac4b2a1c516"

in_docker() {
  # The files belong to another user than the one of the container, and git distrusts that.
  docker run --rm --network none -v "$PWD:/repo:ro" -w /repo \
    -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/repo "$@"
}

failed=0
check() {
  echo "== $1" >&2
  shift
  "$@" || failed=1
}

# All the history: a secret that was deleted later is still public.
check "gitleaks: secretos en el historial" in_docker "$GITLEAKS" git --redact --no-banner --verbose /repo
check "actionlint: errores en los workflows" in_docker "$ACTIONLINT" -color=false
check "zizmor: workflows inseguros" in_docker "$ZIZMOR" --offline --color never .github
exit "$failed"
