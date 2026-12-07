#!/usr/bin/env bash
# Prueba de regresión de check-green.sh en su modo de CI (--require-check).
# Los casos de tests apagados y de suite en rojo se prueban a través del hook,
# en .claude/hooks/test-exigir-verde.sh.
#
#   uso: bash tools/guardrails/test-check-green.sh

set -uo pipefail

script="$(cd "$(dirname "$0")" && pwd)/check-green.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

nuevo_repo() { # nombre script_check
  local r="$tmp/$1"
  git init -q -b sesion-x "$r"
  if [[ -n "$2" ]]; then
    jq -n --arg c "$2" '{name: "x", scripts: {check: $c}}' >"$r/package.json"
  else
    echo '{"name": "x"}' >"$r/package.json"
  fi
  echo "$r"
}

sin_check=$(nuevo_repo sin-check "")
mudo=$(nuevo_repo mudo "exit 0")
verde=$(nuevo_repo verde "echo ' Test Files  2 passed (2)'; echo '      Tests  3 passed (3)'")
# En GitHub Actions, Vitest colorea la salida aunque no haya terminal.
color_verde=$(nuevo_repo color-verde "printf '\\033[2m      Tests \\033[22m \\033[1m\\033[32m3 passed\\033[39m\\033[22m (3)\\n'")
color_saltado=$(nuevo_repo color-saltado "printf '\\033[2m      Tests \\033[22m \\033[1m\\033[32m3 passed\\033[39m\\033[22m | \\033[33m1 skipped\\033[39m (4)\\n'")

fallos=0
probar() { # repo esperado_rc texto_esperado_en_salida args...
  local repo=$1 esperado=$2 texto=$3 out rc
  shift 3
  out=$(bash "$script" "$@" "$repo" 2>&1)
  rc=$?
  if [[ "$rc" == "$esperado" && "$out" == *"$texto"* ]]; then
    printf 'OK     rc=%s [%s] %s\n' "$rc" "$(basename "$repo")" "$*"
  else
    printf 'FALLA  esperado rc=%s con «%s», obtenido rc=%s [%s] %s\n%s\n' \
      "$esperado" "$texto" "$rc" "$(basename "$repo")" "$*" "$out"
    ((fallos++))
  fi
}

echo "--- sin --require-check (modo hook): un repo sin check no se verifica"
probar "$sin_check" 0 ""

echo "--- con --require-check (modo CI): no hay verde sin evidencia"
probar "$sin_check" 1 "no tiene script \`check\`" --require-check
probar "$mudo"      1 "no informó de ningún test" --require-check
probar "$verde"     0 "Tests  3 passed (3)"      --require-check

echo "--- salida con colores ANSI, como en GitHub Actions"
probar "$color_verde"   0 "Tests  3 passed (3)" --require-check
probar "$color_saltado" 1 "saltados o pendientes" --require-check

echo
if ((fallos)); then echo "$fallos caso(s) fallaron"; exit 1; fi
echo "Todos los casos pasan"
