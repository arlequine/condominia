#!/usr/bin/env bash
# Prueba de regresión de exigir-test-primero.sh y no-debilitar-tests.sh.
#
#   uso: bash .claude/hooks/test-hooks-tdd.sh

set -uo pipefail

dir="$(cd "$(dirname "$0")" && pwd)"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Un repo limpio con código, un test y una spec ya confirmados.
nuevo_repo() {
  local r="$tmp/$1"
  mkdir -p "$r/src/m" "$r/specs"
  git init -q -b sesion-x "$r"
  echo 'export const x = 1;' >"$r/src/m/code.ts"
  printf 'test("a", () => { assert.equal(1, 1); assert.ok(true); });\n' >"$r/src/m/code.test.ts"
  echo '# spec' >"$r/specs/hu-01.md"
  git -C "$r" add . && git -C "$r" -c user.name=t -c user.email=t@t commit -q -m init
  echo "$r"
}

limpio=$(nuevo_repo limpio)
con_test=$(nuevo_repo con-test);      echo '// más' >>"$con_test/src/m/code.test.ts"
con_spec=$(nuevo_repo con-spec);      echo 'más' >>"$con_spec/specs/hu-01.md"
con_contrato=$(nuevo_repo con-contrato); echo 'x' >"$con_contrato/src/m/repo.contract.ts"
en_raiz=$(nuevo_repo en-raiz);      echo 'x' >"$en_raiz/src/raiz.test.ts"
con_otro=$(nuevo_repo con-otro);      echo '# notas' >"$con_otro/README.md"

fallos=0
decision() { # hook entrada_json
  local out rc
  out=$(bash "$dir/$1" <<<"$2" 2>&1); rc=$?
  if ((rc == 2)); then echo deny; elif [[ "$out" == *'"ask"'* ]]; then echo ask; else echo allow; fi
}
comprobar() { # esperado obtenido descripción
  if [[ "$1" == "$2" ]]; then printf 'OK     %-5s %s\n' "$2" "$3"
  else printf 'FALLA  esperado=%s obtenido=%s %s\n' "$1" "$2" "$3"; ((fallos++)); fi
}

editar() { # repo archivo_relativo
  jq -n --arg f "$1/$2" --arg d "$1" '{tool_name: "Edit", tool_input: {file_path: $f, old_string: "a", new_string: "b"}, cwd: $d}'
}
p2() { comprobar "$3" "$(decision exigir-test-primero.sh "$(editar "$1" "$2")")" "[$(basename "$1")] $2"; }

echo "--- exigir-test-primero.sh"
p2 "$limpio"       src/m/code.ts          ask
p2 "$limpio"       src/m/nuevo.ts         ask
p2 "$con_test"     src/m/code.ts          allow
p2 "$con_spec"     src/m/code.ts          allow
p2 "$con_contrato" src/m/code.ts          allow
p2 "$con_otro"     src/m/code.ts          ask
p2 "$en_raiz"      src/m/code.ts          allow
p2 "$limpio"       src/m/code.test.ts     allow
p2 "$limpio"       src/m/repo.contract.ts allow
p2 "$limpio"       README.md              allow
p2 "$limpio"       vitest.config.ts       allow

echo "--- no-debilitar-tests.sh"
p3() { # esperado descripción tool archivo old new
  local json
  if [[ "$3" == Edit ]]; then
    json=$(jq -n --arg t "$3" --arg f "$4" --arg o "$5" --arg n "$6" '{tool_name: $t, tool_input: {file_path: $f, old_string: $o, new_string: $n}}')
  else
    json=$(jq -n --arg t "$3" --arg f "$4" --arg c "$6" '{tool_name: $t, tool_input: {file_path: $f, content: $c}}')
  fi
  comprobar "$1" "$(decision no-debilitar-tests.sh "$json")" "$2"
}
t="$limpio/src/m/code.test.ts"
p3 ask   "Edit quita un assert"            Edit "$t" 'assert.equal(a, 1); assert.ok(b);' 'assert.ok(b);'
p3 ask   "Edit quita un expect"            Edit "$t" 'expect(a).toBe(1);' 'a;'
p3 ask   "Edit quita un test"              Edit "$t" 'test("a", () => {}); test("b", () => {});' 'test("a", () => {});'
p3 ask   "Edit cambia test por comentario" Edit "$t" 'test.skip("a", f)' '// a'
p3 allow "Edit añade un assert"            Edit "$t" 'assert.ok(b);' 'assert.ok(b); assert.equal(c, 2);'
p3 allow "Edit cambia el valor esperado"   Edit "$t" 'assert.equal(a, 1);' 'assert.equal(a, 2);'
p3 allow "Edit que no toca aserciones"     Edit "$t" 'const a = 1;' 'const a = 2;'
p3 allow "Edit en código de producción"    Edit "$limpio/src/m/code.ts" 'assert.ok(a);' ''
p3 ask   "Write que vacía un test"         Write "$t" '' 'test("a", () => {});'
p3 allow "Write que conserva todo"         Write "$t" '' "$(cat "$t") // fin"
p3 allow "Write de un test nuevo"          Write "$limpio/src/m/otro.test.ts" '' 'test("x", () => {});'
p3 ask   "Edit en un contrato"             Edit "$limpio/src/m/repo.contract.ts" 'assert.ok(a); assert.ok(b);' 'assert.ok(a);'

echo
if ((fallos)); then echo "$fallos caso(s) fallaron"; exit 1; fi
echo "Todos los casos pasan"
