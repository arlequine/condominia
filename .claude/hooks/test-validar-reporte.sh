#!/usr/bin/env bash
# Prueba de regresión de validar-reporte.sh.
#
#   uso: bash .claude/hooks/test-validar-reporte.sh

set -uo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
hook="$dir/validar-reporte.sh"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Un sitio construido y un repo con el catálogo de reglas de la skill.
sitio="$tmp/sitio"; mkdir -p "$sitio"; echo '<!doctype html>' >"$sitio/index.html"
export SITE_INSPECTOR_ROOT="$sitio"

nuevo_repo() {
  local r="$tmp/$1"
  mkdir -p "$r/.claude/skills/auditar-sitio" "$r/docs/calidad/tech-lead"
  git init -q -b sesion-x "$r"
  echo '[{"id": "SEO-SITEMAP", "area": "seo"}]' >"$r/.claude/skills/auditar-sitio/reglas.json"
  echo "$r"
}

reporte() { # nota
  jq -n --arg g "$1" '{site: "demo", inspected: true, limitations: [], grade: $g, findings: [{
    id: "TL-001", severity: "blocker", area: "seo", rule: "SEO-SITEMAP",
    evidence: {tool: "read_sitemap", detail: "sitemap.found es false"},
    recommendation: "Publicar /sitemap.xml."}]}'
}

valido=$(nuevo_repo valido);       reporte C >"$valido/docs/calidad/tech-lead/demo.json"
invalido=$(nuevo_repo invalido);   reporte A >"$invalido/docs/calidad/tech-lead/demo.json"
vacio=$(nuevo_repo vacio)
sin_reglas=$(nuevo_repo sin-reglas); reporte C >"$sin_reglas/docs/calidad/tech-lead/demo.json"
rm "$sin_reglas/.claude/skills/auditar-sitio/reglas.json"
fuera=$(nuevo_repo fuera);         reporte A >"$fuera/docs/calidad/otro.json"

fallos=0
decision() { # entrada_json → deja allow | deny | block en $obtenido y la salida en $ultima
  local rc
  ultima=$(bash "$hook" <<<"$1" 2>&1); rc=$?
  if ((rc == 2)); then obtenido=deny; elif [[ "$ultima" == *'"block"'* ]]; then obtenido=block; else obtenido=allow; fi
}
comprobar() { # esperado obtenido descripción [texto que debe aparecer]
  if [[ "$1" == "$2" && ( -z "${4:-}" || "$ultima" == *"$4"* ) ]]; then printf 'OK     %-5s %s\n' "$2" "$3"
  else printf 'FALLA  esperado=%s obtenido=%s %s\n%s\n' "$1" "$2" "$3" "$ultima"; ((fallos++)); fi
}

escribir() { # repo archivo_relativo
  jq -n --arg f "$1/$2" --arg d "$1" '{hook_event_name: "PostToolUse", tool_name: "Write", tool_input: {file_path: $f}, cwd: $d}'
}
parar() { # repo stop_hook_active
  jq -n --arg d "$1" --argjson a "$2" '{hook_event_name: "Stop", stop_hook_active: $a, cwd: $d}'
}
post() { decision "$(escribir "$1" "$2")"; comprobar "$3" "$obtenido" "PostToolUse [$(basename "$1")] $2" "${4:-}"; }
stop() { decision "$(parar "$1" "$2")"; comprobar "$3" "$obtenido" "Stop [$(basename "$1")] activo=$2" "${4:-}"; }

echo "--- PostToolUse"
post "$valido"     docs/calidad/tech-lead/demo.json allow
post "$invalido"   docs/calidad/tech-lead/demo.json deny  "La nota declarada es A, pero según los hallazgos es C."
post "$invalido"   src/catalog/types.ts             allow
post "$fuera"      docs/calidad/otro.json           allow
post "$sin_reglas" docs/calidad/tech-lead/demo.json deny  "mal configurado"

echo "--- Stop"
stop "$vacio"    false allow
stop "$valido"   false allow
stop "$invalido" false block "La nota declarada es A"
stop "$invalido" true  allow

echo
if ((fallos)); then echo "$fallos caso(s) fallan"; exit 1; fi
echo "Todos los casos pasan"
