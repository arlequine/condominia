# ADR-0004 · El ciclo TDD lo hacen cumplir hooks del harness

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-11-24 |
| Sesión | S4 |

## Contexto
Las reglas del ciclo estaban solo en `CLAUDE.md`, y una regla escrita es una sugerencia que el agente puede olvidar con un contexto largo. En la misma sesión el agente escribió un adaptador completo antes de que un test lo pidiera e hizo un commit con la cobertura en rojo. Nada se lo impidió.

## Decisión
Tres hooks `PreToolUse` en `.claude/settings.json`:

| Hook | Señal | Decisión | Por qué ese nivel |
|---|---|---|---|
| `exigir-verde.sh` | `git commit` con `npm run check` en rojo, o con `.skip`, `.only` o `.todo` | **deny** | La señal es exacta: nunca hay un commit legítimo en rojo en este repo |
| `exigir-test-primero.sh` | Editar `src/**/*.ts` sin ningún test, contrato ni spec modificado | **ask** | Aproximada: un refactor no toca tests |
| `no-debilitar-tests.sh` | Un cambio en un test que deja menos aserciones o menos tests | **ask** | Aproximada: mover aserciones a una función auxiliar baja la cuenta |

- Cada hook escribe sus límites en la cabecera y tiene un script de regresión (`test-*.sh`).
- Los hooks se nombran por lo que exigen (`exigir-…`, `no-…`), nunca con el prefijo `test-`, que es el de sus pruebas.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Solo reglas en `CLAUDE.md` | No son deterministas: ya fallaron en esta sesión |
| Bloquear (deny) los tres | Las señales 2 y 3 tienen falsos positivos; bloquear empujaría a rodear el hook |
| Hook `Stop` que exija verde al terminar cada turno | Unos 10 s por turno; queda como *sugerido* |
| Hooks de git (`pre-commit`) en lugar de hooks del agente | Protegerían también a las personas, pero no dan al agente el motivo para corregirse. Es complementario: entra con CI en la S6 |

## Consecuencias
- Un commit en rojo es **muy difícil** para el agente dentro de este repo, no imposible. El hook detecta `git … commit` en casi cualquier forma (`command git`, `(git commit)`, `bash -c "…"`, `X=1 git commit`) y pregunta a Vitest si saltó tests, pero no ve `eval`, scripts ni alias. Además, el agente puede editar los propios hooks y `.claude/settings.json`: protegerlos con reglas de permisos (`deny` sobre `Edit(.claude/**)`) queda *sugerido* para la S6.
- Los hooks de Edit y Write no ven cambios hechos desde Bash (`sed -i`, `>`). El de commit sí los alcanza, porque corre la suite completa.
- Lo que un hook **no** detecta: una aserción cambiada por otra que siempre pasa, o una implementación que solo sirve para el dato del test. Para eso están Stryker (ADR-0002) y la revisión adversarial.
- Los hooks solo actúan en sesiones de Claude Code abiertas en `condominia`, no en otros repos ni para personas.
- El hook de commit añade el tiempo de `npm run check` (unos 5 s) a cada commit.

## Cómo se verifica
`bash .claude/hooks/test-exigir-verde.sh` (27 casos) y `bash .claude/hooks/test-hooks-tdd.sh` (23 casos). Si el comportamiento de un hook cambia sin actualizar su test, el test falla.
