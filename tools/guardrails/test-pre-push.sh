#!/usr/bin/env bash
# Prueba de regresión de .githooks/pre-push, en repos temporales y con un remoto local: no sube nada a GitHub.
# Usa el escaneo real (Docker) y unos E2E de mentira, que dejan una marca al ejecutarse.
#
#   uso: bash tools/guardrails/test-pre-push.sh [hook]

set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
# Aunque esta prueba se lance desde un hook de git, nunca toca el repo real.
unset $(git rev-parse --local-env-vars)
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT

# Solo este hook: con pre-commit, los commits de preparación exigirían una suite.
mkdir "$tmp/bin" "$tmp/hooks"
cp "${1:-$root/.githooks/pre-push}" "$tmp/hooks/pre-push"
chmod +x "$tmp/hooks/pre-push"
printf '#!/bin/sh\ntouch e2e-ran\n' >"$tmp/bin/pnpm"
chmod +x "$tmp/bin/pnpm"
export PATH="$tmp/bin:$PATH"

r="" # repo del caso en curso
nuevo_repo() { # nombre
  r="$tmp/$1"
  git init -q --bare "$r.git"
  git init -q -b sesion-x "$r"
  git -C "$r" config user.name t
  git -C "$r" config user.email t@t
  mkdir -p "$r/tools/security" "$r/.github/workflows"
  cp "$root/tools/security/scan.sh" "$r/tools/security/"
  cp "$root/.github/workflows/security.yml" "$r/.github/workflows/"
  cp "$root/.gitleaks.toml" "$r/"
  git -C "$r" add -A
  git -C "$r" commit -qm base
  git -C "$r" remote add origin "$r.git"
  git -C "$r" config core.hooksPath "$tmp/hooks"
}

fallos=0
comprobar() { # descripción condición...
  local d=$1
  shift
  if "$@"; then echo "OK     $d"; else echo "FALLA  $d"; ((fallos++)); fi
}
subida() { git -C "$r.git" rev-parse -q --verify "refs/heads/$1" >/dev/null; }
no() { ! "$@"; }
contiene() { [[ "$1" == *"$2"* ]]; }

nuevo_repo limpio
out=$(git -C "$r" push origin sesion-x 2>&1)
comprobar "sin secretos, sube" subida sesion-x
comprobar "sin secretos, ejecuta los E2E" test -e "$r/e2e-ran"

# Borrar una rama no sube código: ni escaneo ni E2E.
git -C "$r" push -q --no-verify origin sesion-x:otra
rm -f "$r/e2e-ran"
out=$(git -C "$r" push origin :otra 2>&1)
comprobar "borrar una rama remota funciona" no subida otra
comprobar "borrar una rama remota no ejecuta los E2E" no test -e "$r/e2e-ran"

# Se genera aquí: escrita en el archivo, la encontraría el escaneo de este repo.
nuevo_repo secreto
key="ghp_$(head -c 400 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 36)"
echo "token = \"$key\"" >"$r/config.txt"
git -C "$r" add config.txt
git -C "$r" commit -qm "feat: x"
git -C "$r" rm -q config.txt
git -C "$r" commit -qm "fix: x"
out=$(git -C "$r" push origin sesion-x 2>&1)
comprobar "una llave ya borrada en otro commit bloquea el push" no subida sesion-x
comprobar "el bloqueo dice por qué" contiene "$out" "Push bloqueado"
comprobar "el aviso no enseña la llave" no contiene "$out" "$key"
comprobar "con una llave, no llega a los E2E" no test -e "$r/e2e-ran"

[[ $fallos -eq 0 ]] || { echo "$fallos fallos. Última salida:"; echo "$out"; exit 1; }
