# ADR-0020 · Las conversaciones del asistente se guardan con `PostgresSaver`, en un esquema propio

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-09 |
| Sesión | S11 |

## Contexto
Desde la v0.6 de la [spec del asistente](../../specs/asistente-reglamento.md), cada pregunta continúa una conversación guardada durante 90 días, que solo lee su dueño (B-14, B-15). La aprobación humana (B-18) también lo necesita: entre la pausa y la decisión, el estado del grafo tiene que esperar en algún lado, a veces horas y en otra petición.

LangGraph guarda el estado con un *checkpointer*. `@langchain/langgraph-checkpoint-postgres` trae `PostgresSaver`, que escribe en la misma base de Supabase. Pero hace todas sus consultas con la conexión del servidor, nunca como un usuario, así que RLS no lo protege. Y su `setup()` crea sus tablas al arrancar, con los permisos que él decida.

## Decisión
- Las conversaciones se guardan con `PostgresSaver` (`@langchain/langgraph-checkpoint-postgres`), en el esquema `assistant_memory`.
- Sus tablas las crea la migración `*_assistant_threads.sql`, no `setup()`: así se revisan, y ningún rol de la app ni de la API pública las ve. La migración registra sus versiones, y un test comprueba que `setup()` no tiene nada que hacer.
- La puerta es nuestra tabla `public.assistant_threads`, con RLS: en cada pregunta, el servidor comprueba que la conversación es de quien pregunta, y solo después abre el checkpointer.
- Borrar una conversación, por retención o porque se borró la persona, borra lo que guardó el checkpointer (un trigger).
- `PostgresSaver` se construye solo en `src/web/database.ts`, la única excepción documentada a "todo pasa por `asUser`".

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Llamar a `setup()` al arrancar | El esquema cambiaría al actualizar el paquete, sin revisión, y con los permisos que él decida |
| RLS sobre las tablas del checkpointer | No actúa como un usuario: RLS no tendría con quién comparar |
| Guardar la conversación en el navegador | Se pierde al cambiar de dispositivo, y la pausa de la aprobación tiene que esperar en el servidor |
| Un checkpointer propio | Habría que reimplementar lo que LangGraph ya resuelve, también para `interrupt()` |

## Consecuencias
- Si una versión nueva del paquete trae una migración, `memory.integration.test.ts` falla: hay que añadirla a una migración nuestra.
- El aislamiento de las conversaciones depende de que nadie abra el checkpointer sin pasar por `assistant_threads`. Lo dice `docs/stack.md`, y lo prueba el escenario 18 contra Postgres.
- El borrado a los 90 días espera a una tarea programada (P-10, S14).

## Cómo se verifica
`supabase/tests/database/assistant.test.sql` (pgTAP), `src/assistant/postgres/*.integration.test.ts` y el escenario 18 de la spec.
