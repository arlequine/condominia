#!/usr/bin/env bash
# Guardarraíl G2 — la suite está en verde y ningún test está apagado.
# Fuente única para el hook `exigir-verde.sh` (antes del commit) y para la CI
# (`.github/workflows/guardrails.yml`, en cada PR).
#
#   uso:    tools/guardrails/check-green.sh [repo]      (por defecto, el directorio actual)
#   salida: 0 verde · 1 rojo, con el motivo en stderr · repo sin script `check`: 0
#   env:    CHECK_GREEN_TAIL  líneas de `npm run check` que se muestran al fallar (25)
#
# Comprueba, en este orden:
#   1. Tests apagados por texto (.skip, .only, .todo, .skipIf, .runIf, .fails)
#      en *.test.ts y *.contract.ts, incluidos los archivos sin seguimiento.
#   2. `npm run check` (tsc, tests y umbrales de cobertura).
#   3. Tests saltados o pendientes según Vitest, se hayan apagado como se hayan
#      apagado (ctx.skip(), {skip: true}…): lo que el texto no ve.

set -uo pipefail

repo=$(git -C "${1:-.}" rev-parse --show-toplevel 2>/dev/null) || {
  echo "check-green: '${1:-.}' no es un repo de git" >&2
  exit 1
}
[[ -f "$repo/package.json" ]] || exit 0
jq -e '.scripts.check' "$repo/package.json" >/dev/null 2>&1 || exit 0

# 1. Tests apagados, por texto: aviso temprano con el archivo y la línea.
apagados=$(git -C "$repo" grep --untracked -nE '\b(test|it|describe)(\.[A-Za-z]+)*\.(skip|only|todo|skipIf|runIf|fails)\b' -- '*.test.ts' '*.contract.ts' 2>/dev/null)
if [[ -n "$apagados" ]]; then
  {
    echo "Hay tests apagados (.skip, .only, .todo, .skipIf, .runIf o .fails). Un test apagado es falsa cobertura."
    echo "$apagados"
  } >&2
  exit 1
fi

# 2. La suite completa, con los mismos umbrales que se exigen a mano.
if ! salida=$(cd "$repo" && npm run check --silent 2>&1); then
  {
    echo "\`npm run check\` falla. Solo se integra en verde."
    echo "--- últimas líneas ---"
    tail -n "${CHECK_GREEN_TAIL:-25}" <<<"$salida"
  } >&2
  exit 1
fi

# 3. Lo que el texto no ve: si Vitest saltó o dejó pendiente algún test, no es verde.
saltados=$(grep -E '^[[:space:]]*Tests[[:space:]]' <<<"$salida" | grep -E '\b(skipped|todo)\b')
if [[ -n "$saltados" ]]; then
  {
    echo "Vitest informa de tests saltados o pendientes. Un test que no corre es falsa cobertura."
    echo "$saltados"
  } >&2
  exit 1
fi

exit 0
