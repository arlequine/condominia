#!/usr/bin/env bash
# Prueba de regresión de exigir-verde.sh.
# Crea repos temporales con un `npm run check` falso (pasa o falla a voluntad)
# y pasa cada comando por el hook, comparando la decisión con la esperada.
#
#   uso: bash .claude/hooks/test-exigir-verde.sh

set -uo pipefail

hook="$(cd "$(dirname "$0")" && pwd)/exigir-verde.sh"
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
  git -C "$r" add . && git -C "$r" -c user.name=t -c user.email=t@t commit -q -m init
  echo "$r"
}

verde=$(nuevo_repo verde "exit 0")
rojo=$(nuevo_repo rojo "echo 'Tests  1 failed'; exit 1")
sin_check=$(nuevo_repo sin-check "")
apagado=$(nuevo_repo apagado "exit 0")
printf 'test.skip("x", () => {});\n' >"$apagado/a.test.ts"
git -C "$apagado" add a.test.ts
solo=$(nuevo_repo solo "exit 0")
printf 'describe.only("x", () => {});\n' >"$solo/b.contract.ts"
git -C "$solo" add b.contract.ts
nuevo=$(nuevo_repo nuevo "exit 0")
printf 'test.only("x", () => {});\n' >"$nuevo/d.test.ts"   # sin git add: también cuenta
texto=$(nuevo_repo texto "exit 0")
printf '// test.skip( fuera de un archivo de test no cuenta\n' >"$texto/c.ts"
git -C "$texto" add c.ts

fallos=0
probar() { # repo esperado comando
  local out rc r
  out=$(jq -n --arg c "$3" --arg d "$1" '{tool_input: {command: $c}, cwd: $d}' | bash "$hook" 2>&1)
  rc=$?
  if ((rc == 2)); then r=deny; else r=allow; fi
  if [[ "$r" == "$2" ]]; then
    printf 'OK     %-5s [%s] %s\n' "$r" "$(basename "$1")" "$3"
  else
    printf 'FALLA  esperado=%s obtenido=%s [%s] %s\n%s\n' "$2" "$r" "$(basename "$1")" "$3" "$out"
    ((fallos++))
  fi
}

echo "--- suite en verde o en rojo"
probar "$verde"     allow 'git commit -m x'
probar "$rojo"      deny  'git commit -m x'
probar "$rojo"      deny  'git add -A && git commit -m "feat: algo"'
probar "$rojo"      deny  'git -C . commit -m x'
probar "$rojo"      deny  'git -c user.name=t commit --amend --no-edit'
probar "$sin_check" allow 'git commit -m x'

echo "--- no es un commit"
probar "$rojo"      allow 'git status'
probar "$rojo"      allow 'npm test'
probar "$rojo"      allow 'git log --grep commit'
probar "$rojo"      allow 'echo git commit'

echo "--- tests apagados"
probar "$apagado"   deny  'git commit -m x'
probar "$solo"      deny  'git commit -m x'
probar "$texto"     allow 'git commit -m x'
probar "$nuevo"     deny  'git commit -m x'

echo
if ((fallos)); then echo "$fallos caso(s) fallaron"; exit 1; fi
echo "Todos los casos pasan"
