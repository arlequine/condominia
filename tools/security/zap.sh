#!/usr/bin/env bash
# The answers of the running web, seen from outside (docs/security/reporte.md §4). Usage: tools/security/zap.sh <url>
# Leaves reports/zap/zap.json. What it does is in zap.yaml: it only reads. Against a web that is not ours, ask first.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)" || exit 1

readonly ZAP="ghcr.io/zaproxy/zaproxy:stable@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c"
target=${1:?Uso: tools/security/zap.sh <url>}

mkdir -p reports/zap
rm -f reports/zap/zap.json
# The network of this machine, to reach localhost. -silent: it asks nothing of the servers of ZAP.
docker run --rm --network host --user "$(id -u)" -e HOME=/tmp -e "ZAP_TARGET=${target%/}" \
  -v "$PWD/reports/zap:/zap/wrk" -v "$PWD/tools/security/zap.yaml:/zap/zap.yaml:ro" \
  "$ZAP" zap.sh -cmd -silent -dir /tmp/zap -autorun /zap/zap.yaml || exit 1
[[ -s reports/zap/zap.json ]]
