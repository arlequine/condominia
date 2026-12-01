#!/usr/bin/env bash
# Hook PostToolUse (matcher: Edit|Write) y Stop — un reporte de Tech Lead no se entrega sin validar (S5).
#
#   PostToolUse: tras escribir o editar docs/calidad/tech-lead/*.json, corre el validador
#                (tools/tech-lead-report). Si el reporte es inválido, exit 2: los errores
#                vuelven al agente para que lo corrija en el momento. El archivo ya está
#                escrito: aquí no se bloquea la escritura, se corrige.
#   Stop       : si algún reporte de esa carpeta es inválido, el agente no puede terminar
#                el turno ({"decision": "block"}). Es la puerta final.
#   allow      : cualquier otro archivo, o una carpeta sin reportes.
#
# Códigos del validador: 1 = el reporte está mal (lo arregla el agente);
# 2 = el harness está mal configurado (lo arregla una persona: avísale, no lo rodees).
#
# Límites conocidos:
#   - Stop deja terminar si `stop_hook_active` es true (el agente ya está corrigiendo por
#     un bloqueo anterior): sin eso, un reporte imposible de arreglar sería un bucle infinito.
#     Un reporte puede quedar inválido tras ese segundo intento; el PostToolUse lo habrá dicho.
#   - Solo ve Edit y Write: un reporte escrito con Bash (`>`, `tee`) se salta el PostToolUse,
#     pero no el Stop, que revisa la carpeta entera.
#   - Valida contra la carpeta del sitio de SITE_INSPECTOR_ROOT (por defecto ../arlequin-dev/dist,
#     como .mcp.json). Si el sitio cambia, un reporte viejo puede volverse inválido.
#   - Usa el validador del repo donde vive este script y los datos (reportes y catálogo) del
#     repo del `cwd`. En una sesión normal son el mismo repo.

set -uo pipefail

entrada=$(cat)
evento=$(jq -r '.hook_event_name // empty' <<<"$entrada")
cwd=$(jq -r '.cwd // empty' <<<"$entrada")

repo=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
herramientas="$(cd "$(dirname "$0")/../.." && pwd)"
carpeta="docs/calidad/tech-lead"
reglas="$repo/.claude/skills/auditar-sitio/reglas.json"
raiz="${SITE_INSPECTOR_ROOT:-$repo/../arlequin-dev/dist}"

# validar <reporte> → imprime los errores y devuelve el código del validador (0, 1 o 2).
validar() {
  node "$herramientas/tools/tech-lead-report/main.ts" "$1" --rules "$reglas" --root "$raiz" 2>&1 >/dev/null
}

case "$evento" in
  PostToolUse)
    archivo=$(jq -r '.tool_input.file_path // empty' <<<"$entrada")
    [[ "${archivo#"$repo"/}" == "$carpeta"/*.json ]] || exit 0
    salida=$(validar "$archivo"); rc=$?
    case $rc in
      0) exit 0 ;;
      1) printf '%s\nCorrige el reporte y vuelve a escribirlo: no se entrega un reporte inválido.\n' "$salida" >&2 ;;
      *) printf 'El validador de reportes está mal configurado. Avisa al estudiante; no lo rodees.\n%s\n' "$salida" >&2 ;;
    esac
    exit 2
    ;;
  Stop)
    [[ "$(jq -r '.stop_hook_active // false' <<<"$entrada")" == true ]] && exit 0
    shopt -s nullglob
    fallos=""
    for reporte in "$repo/$carpeta"/*.json; do
      salida=$(validar "$reporte") || fallos+="$salida"$'\n'
    done
    [[ -z "$fallos" ]] && exit 0
    jq -n --arg r "Hay reportes de Tech Lead inválidos; corrígelos antes de terminar:"$'\n'"$fallos" \
      '{decision: "block", reason: $r}'
    exit 0
    ;;
esac
exit 0
