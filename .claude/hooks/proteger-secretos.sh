#!/usr/bin/env bash
# Hook PreToolUse (matcher: Bash) — las llaves de .dev.vars no llegan al agente (S13, SEC-06).
#
#   deny (exit 2): nombrar .dev.vars o su copia de dist/ en un comando, y buscar con grep en toda la carpeta.
#   ask  (JSON)  : ejecutar un archivo con --env-file=.dev.vars, como las evaluaciones.
#   allow        : .dev.vars.example y .dev.vars.e2e, que son públicos, y lo que no enseña valores (ls, chmod…).
#
# Completa la regla `Read(.dev.vars)` de settings.json, que cubre Read, Edit y comandos como cat, pero no un script.
#
# Límites conocidos: analiza el TEXTO del comando. No ve un nombre construido por partes (`.dev.v*`, variables) ni lo que
# hace un script por dentro. Protege contra descuidos y contra instrucciones simples escondidas en un archivo; contra lo
# demás haría falta aislar el proceso (sandbox).
#   - Parte por ; | && también dentro de comillas (posibles falsos bloqueos al nombrar el archivo en un mensaje).

set -uo pipefail

comando=$(jq -r '.tool_input.command // empty')
[[ -z "$comando" ]] && exit 0

# El archivo, o cualquiera de la familia salvo los dos públicos.
readonly SECRETO='\.dev\.vars(?!\.(example|e2e)(?![\w.]))'

denegar() {
  {
    echo "Bloqueado por el harness (.claude/hooks/proteger-secretos.sh): $1"
    echo "No lo rodees: si necesitas un valor de .dev.vars, pídeselo al estudiante. Los nombres están en .dev.vars.example."
  } >&2
  exit 2
}

preguntar=0
while IFS= read -r segmento; do
  read -ra t <<<"$segmento"
  ((${#t[@]} == 0)) && continue

  if [[ "${t[0]}" == grep ]]; then
    recursivo=0 acotado=0 rutas=()
    for x in "${t[@]:1}"; do
      x=${x//[\"\']/}
      case "$x" in
        --include=*) acotado=1 ;;
        --recursive | --dereference-recursive) recursivo=1 ;;
        --*) ;;
        -*[rR]*) recursivo=1 ;;
        -*) ;;
        *) rutas+=("$x") ;;
      esac
    done
    if ((recursivo && !acotado)); then
      # La primera es el patrón. Sin rutas, busca en la carpeta actual.
      ((${#rutas[@]} <= 1)) && denegar "grep en toda la carpeta también lee .dev.vars. Usa git grep"
      for ruta in "${rutas[@]:1}"; do
        [[ "$ruta" =~ ^(\.|\./|/.*|~.*|\.\..*|(\./)?dist(/.*)?)$ ]] && denegar "grep en $ruta también lee .dev.vars. Usa git grep"
      done
    fi
  fi

  grep -qP "$SECRETO" <<<"$segmento" || continue

  case "${t[0]} ${t[1]:-}" in
    "ls "* | "stat "* | "chmod "* | "git commit" | "git check-ignore" | "git grep") continue ;;
  esac
  # Sin el --env-file, ¿queda otra mención, o código escrito en el propio comando?
  resto=$(sed -E 's/--env-file[= ][^ ]+//' <<<"$segmento")
  if [[ "$resto" != "$segmento" ]] && ! grep -qP "$SECRETO|\s(-e|-p|-pe|--eval|--print)\b" <<<"$resto"; then
    preguntar=1
    continue
  fi
  denegar "el comando nombra .dev.vars, que tiene llaves reales"
done < <(sed -E 's/(\&\&|\|\||;|\|)/\n/g' <<<"$comando")

if ((preguntar)); then
  jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: "Este comando recibe las llaves reales de .dev.vars. Autorízalo solo si conoces el archivo que ejecuta."}}'
fi
exit 0
