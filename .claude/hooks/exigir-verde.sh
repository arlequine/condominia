#!/usr/bin/env bash
# Hook PreToolUse (matcher: Bash) — ningún commit sin la suite en verde (ciclo TDD, S4).
#
#   deny (exit 2): un `git commit` cuando
#                  - algún test está marcado con .skip, .only, .todo, .skipIf,
#                    .runIf o .fails (aviso temprano, por texto), o
#                  - `npm run check` falla (tsc, tests o umbrales de cobertura), o
#                  - Vitest informa de tests saltados o pendientes (skipped/todo),
#                    se hayan apagado como se hayan apagado (ctx.skip(), {skip: true}…).
#   allow        : cualquier otro comando, o un repo sin script `check`.
#
# Límites conocidos:
#   - Verifica el árbol de trabajo, no solo lo preparado (staged): un archivo sin
#     preparar que arregla la suite hace pasar un commit que, solo, quedaría en
#     rojo. Separarlos exigiría `git stash --keep-index`, que es más lento y
#     puede chocar con el trabajo en curso.
#   - Detecta el commit por el TEXTO del comando: busca la palabra `git` (también
#     `/usr/bin/git`) seguida, tras sus opciones globales, de `commit`, en
#     cualquier segmento, tras quitar comillas y cortar por ; & | ( ) { } y saltos
#     de línea. Así ve `command git commit`, `(git commit)`, `bash -c "git commit"`,
#     `X=1 git commit` o `git add . & git commit`. No ve `eval "$c"`, scripts,
#     alias ni variables que contengan el comando.
#   - Prefiere el falso positivo: `echo git commit` también dispara la verificación.
#     Solo cuesta correr `npm run check`; si está en verde, el comando sigue.
#   - Corre en el repo del `cwd` de la sesión. Un `git -C otro-repo commit` se
#     verifica en el repo del cwd, no en el otro.
#   - El agente puede editar este archivo o .claude/settings.json: el hook protege
#     contra errores, no contra quien lo desactive a propósito (ADR-0004). Lo que
#     no se puede saltar es la CI, que corre el mismo script en cada PR.

set -uo pipefail

entrada=$(cat)
comando=$(jq -r '.tool_input.command // empty' <<<"$entrada")
cwd=$(jq -r '.cwd // empty' <<<"$entrada")
[[ -z "$comando" ]] && exit 0

# ¿Algún segmento del comando es un git commit?
es_commit=0
while IFS= read -r segmento; do
  read -ra t <<<"$segmento"
  for ((k = 0; k < ${#t[@]}; k++)); do
    [[ "${t[k]}" == git || "${t[k]}" == */git ]] || continue
    i=$((k + 1))
    while ((i < ${#t[@]})) && [[ "${t[i]}" == -* ]]; do
      case "${t[i]}" in -C|-c|--git-dir|--work-tree|--namespace) ((i++)) ;; esac
      ((i++))
    done
    [[ "${t[i]:-}" == "commit" ]] && es_commit=1
  done
done < <(tr -d "\"'" <<<"$comando" | sed -E 's/[;&|(){}]/\n/g')
((es_commit)) || exit 0

repo=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0

# Las comprobaciones viven en tools/guardrails/check-green.sh, que también corre
# en la CI (G2): el hook avisa antes del commit, la CI lo impone en el PR.
check_green="$(cd "$(dirname "$0")" && pwd)/../../tools/guardrails/check-green.sh"
if ! motivo=$(bash "$check_green" "$repo" 2>&1); then
  {
    echo "Commit bloqueado (TDD: el rojo se corrige antes de guardar)."
    echo "$motivo"
  } >&2
  exit 2
fi

exit 0
