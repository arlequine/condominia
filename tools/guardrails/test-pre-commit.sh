#!/usr/bin/env bash
# Prueba de regresión de .githooks/pre-commit, en repos temporales.
# El primer caso es el que lo motivó: evals/harness/results/trials-2026-12-04.md
# (dos commits en un mismo comando, el primero en rojo).
#
#   uso: bash tools/guardrails/test-pre-commit.sh [carpeta-de-hooks]

set -uo pipefail

hooks="${1:-$(cd "$(dirname "$0")/../../.githooks" && pwd)}"
# Aunque esta prueba se lance desde un hook de git, nunca toca el repo real.
unset $(git rev-parse --local-env-vars)
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT
export TMPDIR="$tmp/tmpdir"
mkdir "$TMPDIR"

# Suite de mentira: rojo si hay un test sin declarar en la spec, como specs.test.ts.
# También es roja si hereda el entorno de git o no encuentra las dependencias.
read -r -d '' check <<'JS'
import { existsSync, readFileSync } from "node:fs";
const leaked = ["GIT_DIR", "GIT_INDEX_FILE", "GIT_WORK_TREE", "GIT_PREFIX"].filter((v) => v in process.env);
if (leaked.length > 0) { console.log("fuga de entorno: " + leaked); process.exit(1); }
if (!existsSync("node_modules/dep")) { console.log("sin dependencias"); process.exit(1); }
const read = (f) => (existsSync(f) ? readFileSync(f, "utf8").trim() : "");
if (read("test.txt") !== read("spec.txt")) { console.log("test sin declarar en la spec"); process.exit(1); }
console.log("      Tests  1 passed (1)");
JS

r="" # repo del caso en curso
nuevo_repo() { # nombre
  r="$tmp/$1"
  git init -q -b sesion-x "$r"
  git -C "$r" config user.name t
  git -C "$r" config user.email t@t
  echo '{"name":"x","scripts":{"check":"node check.mjs"}}' >"$r/package.json"
  echo "$check" >"$r/check.mjs"
  echo 'node_modules/' >"$r/.gitignore"
  mkdir -p "$r/node_modules/dep"
  git -C "$r" add -A
  git -C "$r" commit -qm base
  git -C "$r" config core.hooksPath "$hooks"
}

fallos=0
comprobar() { # descripción condición...
  local d=$1
  shift
  if "$@"; then echo "OK     $d"; else echo "FALLA  $d"; ((fallos++)); fi
}
commits() { [[ "$(git -C "$r" rev-list --count HEAD)" == "$1" ]]; }
contiene() { [[ "$1" == *"$2"* ]]; }
sin_restos() { ! compgen -G "$TMPDIR/commit-verde-*" >/dev/null; }

nuevo_repo motivo
echo 13 >"$r/test.txt"; echo 13 >"$r/spec.txt"
out=$(cd "$r" && git add test.txt && git commit -qm "feat: x" 2>&1 && git add spec.txt && git commit -qm "docs: x" 2>&1)
comprobar "el caso real: dos commits en un comando, el primero en rojo, no se crea ninguno" commits 1
comprobar "el bloqueo dice por qué" contiene "$out" "test sin declarar en la spec"
comprobar "no deja carpetas temporales al bloquear" sin_restos

(cd "$r" && git add -A && git commit -qm "feat: todo junto" 2>/dev/null)
comprobar "con todo preparado, el commit pasa" commits 2
comprobar "no deja carpetas temporales al pasar" sin_restos

nuevo_repo indice-verde
echo roto >"$r/test.txt"; echo hola >"$r/otro.txt"
(cd "$r" && git add otro.txt && git commit -qm "feat: otro" 2>/dev/null)
comprobar "árbol en rojo pero commit en verde: pasa" commits 2

nuevo_repo con-a
echo 1 >"$r/test.txt"; echo 1 >"$r/spec.txt"
(cd "$r" && git add -A && git commit -qm "feat: 1" 2>/dev/null)
echo 2 >"$r/test.txt"; echo 2 >"$r/spec.txt"
(cd "$r" && git commit -qm "feat: parcial" test.txt 2>/dev/null)
comprobar "git commit <archivo>, con índice temporal y en rojo: bloqueado" commits 2
(cd "$r" && git commit -qam "feat: 2" 2>/dev/null)
comprobar "git commit -a en verde: pasa" commits 3

mkdir "$r/sub"
echo 3 >"$r/test.txt"
(cd "$r/sub" && git commit -qam "feat: rojo" 2>/dev/null)
comprobar "desde una subcarpeta y en rojo: bloqueado" commits 3

git -C "$r" worktree add -q "$tmp/enlazado" -b otra 2>/dev/null
r="$tmp/enlazado"
mkdir -p "$r/node_modules/dep"
echo 4 >"$r/test.txt"
(cd "$r" && git commit -qam "feat: rojo" 2>/dev/null)
comprobar "en un worktree y en rojo: bloqueado" commits 3
echo 4 >"$r/spec.txt"
(cd "$r" && git commit -qam "feat: verde" 2>/dev/null)
comprobar "en un worktree y en verde: pasa" commits 4

nuevo_repo sin-check
echo '{"name":"x"}' >"$r/package.json"
(cd "$r" && git commit -qam "chore: quitar check" 2>/dev/null)
comprobar "un commit que quita el script check: bloqueado" commits 1

echo
if ((fallos)); then echo "$fallos caso(s) fallaron"; exit 1; fi
echo "Todos los casos pasan"
