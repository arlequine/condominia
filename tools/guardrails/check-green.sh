#!/usr/bin/env bash
# Guardarraíl G2 — la suite está en verde y ningún test está apagado.
# Fuente única para el hook `exigir-verde.sh` (antes del commit) y para la CI
# (`.github/workflows/guardrails-green.yml`, en cada PR).
#
#   uso:    tools/guardrails/check-green.sh [--require-check] [repo]   (repo: por defecto, el actual)
#   salida: 0 verde, con el resumen de Vitest en stdout como evidencia
#           1 rojo, con el motivo en stderr
#   --require-check (modo CI): un repo sin script `check`, o un `check` que no
#           informa de ningún test, es rojo. Sin la opción (modo hook), un repo
#           sin `check` no se verifica: el hook corre en repos que no son este.
#   env:    CHECK_GREEN_TAIL  líneas de `pnpm run check` que se muestran al fallar (25)
#
# Comprueba, en este orden:
#   1. Tests apagados por texto (.skip, .only, .todo, .skipIf, .runIf, .fails)
#      en *.test.ts y *.contract.ts, incluidos los archivos sin seguimiento.
#   2. `pnpm run check` (tsc, lint, formato, tests y umbrales de cobertura).
#   3. Tests saltados o pendientes según Vitest, se hayan apagado como se hayan
#      apagado (ctx.skip(), {skip: true}…): lo que el texto no ve.
#   4. Evidencia: el resumen de Vitest. Con --require-check, sin resumen no hay verde.

set -uo pipefail

exigir_check=0
if [[ "${1:-}" == "--require-check" ]]; then
  exigir_check=1
  shift
fi

repo=$(git -C "${1:-.}" rev-parse --show-toplevel 2>/dev/null) || {
  echo "check-green: '${1:-.}' no es un repo de git" >&2
  exit 1
}
if ! jq -e '.scripts.check' "$repo/package.json" >/dev/null 2>&1; then
  if ((exigir_check)); then
    echo "El repo no tiene script \`check\` en package.json: no hay suite que verificar, así que no hay verde." >&2
    exit 1
  fi
  exit 0
fi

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
# Sin instalar nada: en el pre-commit, node_modules es un enlace al del repo real.
if ! salida=$(cd "$repo" && pnpm_config_verify_deps_before_run=false pnpm --silent run check 2>&1); then
  {
    echo "\`pnpm run check\` falla. Solo se integra en verde."
    echo "--- últimas líneas ---"
    tail -n "${CHECK_GREEN_TAIL:-25}" <<<"$salida"
  } >&2
  exit 1
fi

# Sin colores: en GitHub Actions, Vitest pinta la salida aunque no haya terminal,
# y un código ANSI delante de "Tests" deja ciegos los pasos 3 y 4.
salida=$(sed -E $'s/\x1b\\[[0-9;]*m//g' <<<"$salida")

# 3. Lo que el texto no ve: si Vitest saltó o dejó pendiente algún test, no es verde.
saltados=$(grep -E '^[[:space:]]*Tests[[:space:]]' <<<"$salida" | grep -E '\b(skipped|todo)\b')
if [[ -n "$saltados" ]]; then
  {
    echo "Vitest informa de tests saltados o pendientes. Un test que no corre es falsa cobertura."
    echo "$saltados"
  } >&2
  exit 1
fi

# 4. Evidencia: un verde tiene que poder distinguirse de "no se hizo nada".
resumen=$(grep -E '^[[:space:]]*(Test Files|Tests)[[:space:]]' <<<"$salida")
if [[ -z "$resumen" ]] && ((exigir_check)); then
  {
    echo "\`pnpm run check\` pasó pero Vitest no informó de ningún test: un verde sin tests no demuestra nada."
    echo "--- últimas líneas ---"
    tail -n "${CHECK_GREEN_TAIL:-25}" <<<"$salida"
  } >&2
  exit 1
fi
[[ -n "$resumen" ]] && echo "$resumen"
exit 0
