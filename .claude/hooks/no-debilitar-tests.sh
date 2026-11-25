#!/usr/bin/env bash
# Hook PreToolUse (matcher: Edit|Write) — un test no se debilita en silencio (ciclo TDD, S4).
#
#   ask   (JSON): un cambio en un *.test.ts o *.contract.ts que deja menos
#                 aserciones (assert…( / expect( ) o menos tests (test( / it( )
#                 de los que había en el fragmento o en el archivo.
#   allow       : todo lo demás: añadir, mover o reescribir sin perder ninguna.
#
# La trampa que busca: poner un test en verde quitándole lo que comprueba.
# Límites conocidos:
#   - Cuenta llamadas, no lo que comprueban: cambiar `assert.equal(x, 3)` por
#     `assert.ok(true)` mantiene la cuenta y pasa. Eso lo detecta Stryker o la
#     revisión adversarial (tema 7), no un conteo.
#   - En Edit compara solo el fragmento reemplazado (old_string → new_string).
#   - Mover aserciones a una función auxiliar baja la cuenta: es un falso
#     positivo, y por eso pregunta en vez de bloquear.
#   - Solo ve Edit y Write: borrar aserciones con Bash (`sed -i`) no pasa por
#     aquí. Stryker y specs.test.ts lo notan después; este hook, no.

set -uo pipefail

entrada=$(cat)
herramienta=$(jq -r '.tool_name // empty' <<<"$entrada")
archivo=$(jq -r '.tool_input.file_path // empty' <<<"$entrada")
[[ "$archivo" == *.test.ts || "$archivo" == *.contract.ts ]] || exit 0

aserciones() { grep -oE '\bassert(\.[A-Za-z]+)?\(|\bexpect\(' | wc -l; }
tests() { grep -oE '\b(test|it)(\.[A-Za-z]+)?\(' | wc -l; }

case "$herramienta" in
  Edit)
    antes=$(jq -r '.tool_input.old_string // empty' <<<"$entrada")
    despues=$(jq -r '.tool_input.new_string // empty' <<<"$entrada") ;;
  Write)
    [[ -f "$archivo" ]] || exit 0 # archivo nuevo: no hay nada que debilitar
    antes=$(cat "$archivo")
    despues=$(jq -r '.tool_input.content // empty' <<<"$entrada") ;;
  *) exit 0 ;;
esac

a_antes=$(aserciones <<<"$antes"); a_despues=$(aserciones <<<"$despues")
t_antes=$(tests <<<"$antes"); t_despues=$(tests <<<"$despues")

perdidas=()
((a_despues < a_antes)) && perdidas+=("aserciones: $a_antes → $a_despues")
((t_despues < t_antes)) && perdidas+=("tests: $t_antes → $t_despues")
((${#perdidas[@]})) || exit 0

motivo="TDD: este cambio en $(basename "$archivo") quita comprobaciones ($(IFS=';'; echo "${perdidas[*]}" | sed 's/;/; /g')). Hacer pasar un test quitándole lo que comprueba es falsa cobertura. Autorízalo solo si el escenario de la spec cambió o si las aserciones se movieron a otro lugar."
jq -n --arg m "$motivo" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $m}}'
exit 0
