#!/usr/bin/env bash
# Hook PreToolUse (matcher: Edit|Write) — el test va antes que el código (ciclo TDD, S4).
#
#   ask   (JSON): editar código de producción (src/**/*.ts que no es test ni
#                 contrato) cuando en el árbol de trabajo no hay ningún test,
#                 contrato ni spec modificado o nuevo.
#   allow       : todo lo demás, incluido editar código cuando ya hay un test
#                 o una spec en curso.
#
# Es "ask" y no "deny" porque la señal es aproximada:
#   - Un refactor legítimo cambia código sin tocar tests (los existentes lo cubren).
#   - Un test en curso no tiene por qué estar en rojo ni ser de este módulo:
#     el hook ve que hay un test modificado, no que ese test pida este cambio.
#   - Tras un commit, el árbol queda limpio: el siguiente cambio de código
#     vuelve a preguntar hasta que se toque un test.

set -uo pipefail

entrada=$(cat)
archivo=$(jq -r '.tool_input.file_path // empty' <<<"$entrada")
cwd=$(jq -r '.cwd // empty' <<<"$entrada")
[[ -z "$archivo" ]] && exit 0

repo=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
relativo=${archivo#"$repo"/}

# Solo código de producción: src/**/*.ts que no sea test ni contrato.
[[ "$relativo" == src/*.ts ]] || exit 0
[[ "$relativo" == *.test.ts || "$relativo" == *.contract.ts ]] && exit 0

# ¿Hay algún test, contrato o spec modificado o nuevo en el árbol de trabajo?
if git -C "$repo" status --porcelain --untracked-files=all -- 'src/**/*.test.ts' 'src/**/*.contract.ts' 'specs/*.md' \
  | grep -q .; then
  exit 0
fi

motivo="TDD: vas a cambiar código de producción ($relativo) sin ningún test, contrato ni spec modificado en el árbol de trabajo. Si es un refactor cubierto por los tests actuales, autorízalo; si es comportamiento nuevo, escribe antes el test en rojo."
jq -n --arg m "$motivo" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $m}}'
exit 0
