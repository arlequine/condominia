# ADR-0008 · Un modelo juzga las excepciones de G3 y lo comenta en el PR, sin bloquear

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-04 |
| Sesión | S6 |

## Contexto
G3 (ADR-0007) acepta una excepción `Sin ADR: <motivo>` en la descripción del PR. Un script solo puede comprobar que el motivo **existe**. En el PR de prueba #6, `Sin ADR: no hace falta` desbloqueó el merge sin tocar el código. Quien redacta la descripción, a menudo el agente, puede saltarse G3 con una línea. Decidir si un motivo **es válido** requiere criterio.

## Decisión
Un script propio con `@anthropic-ai/sdk` (`tools/guardrails/adr-review/`) juzga la excepción y publica el veredicto como comentario del PR.

- **Solo actúa si G3 terminó en «excepción declarada».** En el resto de los PR no llama al modelo y no cuesta nada.
- **Una sola petición, sin herramientas, con salida estructurada** (`{ verdict: "accepted" | "rejected", reason }`, validada con Zod). El modelo no puede leer el repo, ejecutar nada ni escribir en GitHub: el comentario lo publica el workflow.
- **Modelo `claude-opus-5-5`** con `effort: "medium"` explícito y `fallbacks: "default"` ante un rechazo del modelo. `REVIEW_MODEL` permite cambiarlo para comparar costos (tema 3 de la S6).
- **La política de ADR sale de la base del PR** (`docs/adr/README.md` en `main`), no de la cabeza: un PR podría reescribir su copia para que cualquier excepción valga.
- **La descripción es texto de un tercero.** Entra como datos entre etiquetas, con `<` y `>` escapados para que no pueda cerrar el bloque. El prompt de sistema dice que esos datos no son instrucciones.
- **No bloquea.** El job no está en el ruleset. Un juez sin calibrar que bloquea sería otro guardarraíl que miente. La calibración contra el criterio de una persona confirma que no debe bloquear: con diez casos reservados coincidió en 8 (kappa 0,60), pero aceptó una excepción que la persona rechazó, y el listón fijado antes de medir no admitía ninguna ([lectura](../../evals/judge/results/judge-2026-12-07T21-03-holdout/lectura.md)).
- **Nunca falla en silencio.** Una excepción sin `ANTHROPIC_API_KEY`, sin política en la base o con el modelo inaccesible sale con 2 y pone el job en rojo. Un rechazo del modelo o una respuesta ilegible se comentan como «Sin veredicto», nunca como aceptada.
- **Un solo comentario por PR.** Se actualiza en cada evaluación (`gh pr comment --edit-last`).
- **Registra lo que cuesta.** Cada llamada escribe en el log del job los tokens (entrada, caché leída y escrita, salida y la parte de razonamiento) y el costo en USD según `cost.ts`. El comentario nombra el modelo que respondió de verdad, que con un fallback puede ser otro. El fallback del servidor solo se envía a los modelos que lo admiten: Claude Haiku 5.5 no lo admite.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| `anthropics/claude-code-action` (Claude Code en la CI) | Es un bucle de agente con herramientas y un token: el texto del PR llega a algo que puede actuar, el costo por PR es variable y es difícil de probar. Una revisión general del PR queda *sugerida* para más adelante |
| Que el juez bloquee desde el principio | Sin calibrar no sabemos cuánto coincide con una persona |
| Leer la política de ADR de la cabeza del PR | El PR podría cambiarla a su favor |
| Texto libre en lugar de salida estructurada | Habría que interpretar la respuesta, y una respuesta ambigua podría leerse como aceptada |
| Claude Haiku 5.5 por defecto | Cuesta unas 40 veces menos (medido) y coincidió en los dos casos fáciles del PR #7. Pero el ahorro absoluto es ~0,008 USD por excepción, y que juzgue igual de bien en casos difíciles está sin medir. La calibración de la S6 solo midió Opus 5.5 |

## Consecuencias
- Una excepción débil queda señalada en el PR, a la vista de quien fusiona.
- **Costo medido:** unos 0,008 USD por excepción juzgada con Opus 5.5 (~1,45k tokens de entrada, ~110 de salida, sin razonamiento). La estimación inicial era 0,04 USD: suponía ~1,5k tokens de salida. Con Haiku 5.5 cuesta ~0,0002 USD. Los PR sin excepción cuestan 0. Detalle: [`evals/harness/results/reviewer-cost-2026-12-04.md`](../../evals/harness/results/reviewer-cost-2026-12-04.md).
- **Nueva dependencia:** `@anthropic-ai/sdk`, y un secreto del repo (`ANTHROPIC_API_KEY`) que gestiona el estudiante.
- **Riesgo conocido:** el job ejecuta el script de la cabeza del PR con el secreto en el entorno. Un PR del propio repo podría modificar el script para filtrar la clave. Los PR desde forks no reciben secretos. *Pendiente* tras fusionar este PR: ejecutar el revisor desde el código de `main` y leer de la cabeza solo los datos.
- **Riesgo conocido:** la inyección en la descripción se mitiga (datos escapados, sin herramientas, salida estructurada, no bloquea), pero no se elimina. El peor caso es un comentario «Aceptada» equivocado que una persona puede leer.

## Cómo se verifica
- `npx vitest run tools/guardrails/adr-review`: el prompt, el comentario exacto, la política leída de la base, la llamada al SDK (modelo, `effort`, formato, `fallbacks` según el modelo), la lectura de `usage`, el costo calculado y los fallos visibles.
- En un PR con `Sin ADR: no hace falta`, el job «Revisor de excepciones (no bloquea)» comenta **Rechazada**.
