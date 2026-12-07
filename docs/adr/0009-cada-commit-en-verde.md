# ADR-0009 · Cada commit se comprueba por sí solo, con un hook `pre-commit` de git

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-07 |
| Sesión | S6 |

## Contexto
La regla es «solo se hace commit en verde» (ADR-0004). El hook `exigir-verde.sh` corre antes del **comando** del agente y mira el **árbol de trabajo**, un límite que ya documentaba. Las evals midieron cuánto pesa: en la tarea «correo» con harness se coló un commit en rojo en **3 de 4** ejecuciones ([lectura](../../evals/harness/results/trials-2026-12-04.md)).

Mirar el índice desde ese hook no bastaría. En `git add a && git commit && git add b && git commit`, cuando el hook corre todavía no hay nada preparado.

## Decisión
Un hook `pre-commit` de git (`.githooks/pre-commit`) copia el índice a una carpeta temporal y ejecuta ahí `check-green.sh --require-check`.

- **Lo lanza git en cada commit**, también si hay varios en un comando o si el commit lo hace una persona.
- **Quita las variables de entorno de git antes de correr la suite.** Con `GIT_DIR` o `GIT_INDEX_FILE`, los tests que crean repos temporales trabajarían sobre el repo real.
- **Se activa solo:** el script `prepare` de `package.json` apunta `core.hooksPath` a `.githooks` en cada `npm install` o `npm ci`.
- **`exigir-verde.sh` se queda:** avisa al agente antes y no depende de que el hook de git esté activado.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Que `exigir-verde.sh` mire el índice | No ve lo que el propio comando prepara después |
| `git stash --keep-index` | Toca el trabajo en curso; un fallo a medias puede perderlo |
| Husky | Una dependencia para lo que hace una línea de configuración |
| Que la CI compruebe cada commit del PR | Es lo único que no se puede saltar, pero llega tarde y obliga a reescribir historia. Queda *sugerido* |

## Consecuencias
- Un commit intermedio en rojo se bloquea al crearlo, y `git bisect` es fiable.
- El agente corre la suite dos veces por commit (unos 4 s cada una).
- **Se puede saltar** con `git commit --no-verify`, y git no lo ejecuta en un rebase, un cherry-pick ni una fusión automática. En el PR, G2 sigue comprobando solo el estado final.
- Usa las dependencias instaladas, no las que declare el commit.

## Cómo se verifica
- `bash tools/guardrails/test-pre-commit.sh` (12 casos, también en la CI). El primero es el que lo motivó.
- Repetido sobre el trabajo real de la ablación: bloquea el primer commit (1 test en rojo de 244) y acepta los cambios juntos.
