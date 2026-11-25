#!/usr/bin/env bash
# Hook PreToolUse (matcher: Bash) — ningún commit sin la suite en verde (ciclo TDD, S4).
#
#   deny (exit 2): un `git commit` cuando
#                  - algún test está marcado con .skip, .only o .todo, o
#                  - `npm run check` falla (tsc, tests o umbrales de cobertura).
#   allow        : cualquier otro comando, o un repo sin script `check`.
#
# Límites conocidos:
#   - Verifica el árbol de trabajo, no solo lo preparado (staged): un archivo sin
#     preparar que arregla la suite hace pasar un commit que, solo, quedaría en
#     rojo. Separarlos exigiría `git stash --keep-index`, que es más lento y
#     puede chocar con el trabajo en curso.
#   - Detecta el commit por el TEXTO del comando, igual que proteger-git.sh: no
#     ve `eval`, scripts ni alias.
#   - Corre en el repo del `cwd` de la sesión. Un `git -C otro-repo commit` se
#     verifica en el repo del cwd, no en el otro.

set -uo pipefail

entrada=$(cat)
comando=$(jq -r '.tool_input.command // empty' <<<"$entrada")
cwd=$(jq -r '.cwd // empty' <<<"$entrada")
[[ -z "$comando" ]] && exit 0

# ¿Algún segmento del comando es un git commit?
es_commit=0
while IFS= read -r segmento; do
  read -ra t <<<"$segmento"
  ((${#t[@]} == 0)) && continue
  [[ "${t[0]}" != "git" ]] && continue
  i=1
  while ((i < ${#t[@]})) && [[ "${t[i]}" == -* ]]; do
    case "${t[i]}" in -C|-c|--git-dir|--work-tree|--namespace) ((i++)) ;; esac
    ((i++))
  done
  [[ "${t[i]:-}" == "commit" ]] && es_commit=1
done < <(sed -E 's/(\&\&|\|\||;|\|)/\n/g' <<<"$comando")
((es_commit)) || exit 0

repo=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
[[ -f "$repo/package.json" ]] || exit 0
jq -e '.scripts.check' "$repo/package.json" >/dev/null 2>&1 || exit 0

# 1. Tests apagados: un .skip o un .only deja la suite en verde sin correr todo.
apagados=$(git -C "$repo" grep --untracked -nE '\b(test|it|describe)\.(skip|only|todo)\(' -- '*.test.ts' '*.contract.ts' 2>/dev/null)
if [[ -n "$apagados" ]]; then
  {
    echo "Commit bloqueado: hay tests apagados (.skip, .only o .todo). Un test apagado es falsa cobertura."
    echo "$apagados"
  } >&2
  exit 2
fi

# 2. La suite completa, con los mismos umbrales que se exigen a mano.
if ! salida=$(cd "$repo" && npm run check --silent 2>&1); then
  {
    echo "Commit bloqueado: \`npm run check\` falla. En este repo solo se hace commit en verde (TDD: el rojo se corrige antes de guardar)."
    echo "--- últimas líneas ---"
    tail -n 25 <<<"$salida"
  } >&2
  exit 2
fi

exit 0
