# ADR-0019 · Una conversación larga se recorta al enviarla, no se resume

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-09 |
| Sesión | S11 |

## Contexto
Desde la v0.6 de la [spec del asistente](../../specs/asistente-reglamento.md), cada pregunta continúa una conversación que dura hasta 90 días (B-14). Si se envía entera, cada pregunta cuesta más que la anterior (RNF-06) y tarda más (RNF-07). Además, el modelo atiende peor lo que queda en medio de un contexto largo. Al final, la llamada falla por exceder el contexto.

LangChain ofrece `summarizationMiddleware` para `createAgent`: cuando el historial pasa de un umbral, un modelo resume lo antiguo y **reemplaza el estado** por el resumen, como un `HumanMessage`, más los mensajes recientes.

## Decisión
- El modelo recibe como máximo las 5 últimas preguntas de la conversación, cada una completa, con todas sus vueltas y resultados (B-17, S-06).
- El recorte se hace solo en lo que se envía: en `wrapModelCall` en `createAgent` y en `callModel` en `StateGraph`, con `sentToTheModel` (`src/assistant/history.ts`). El checkpoint guarda todo, y la pantalla lo muestra.
- Se corta siempre donde empieza una pregunta: nunca se envía una petición de herramienta sin su resultado.
- No se usa `summarizationMiddleware`.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| `summarizationMiddleware` | Reescribe el estado guardado. La pantalla mostraría el resumen como una pregunta y perdería las antiguas con sus artículos (B-10). Si la pregunta en curso queda dentro del resumen, el último `HumanMessage` es el resumen: las vueltas se vuelven a contar desde ahí (rompe B-06) y se pierden los artículos ya encontrados (B-10). El resumen lo escribe un modelo: el asistente podría responder con él sin buscar (B-05), y guardarlo como si fuera un hecho. Cada resumen es otra llamada al modelo |
| Recortar por tokens | Depende del tokenizador de cada proveedor (B-11), y puede cortar a mitad de una pregunta |
| Enviar la conversación entera | El costo y la latencia crecen sin límite, hasta exceder el contexto |

## Consecuencias
- Lo que pasó hace más de 5 preguntas se olvida. Si la persona vuelve a ello, el asistente busca de nuevo, que es lo que pide B-05.
- Una pregunta con muchas vueltas pesa más que otra sin búsquedas: el límite cuenta preguntas, no tokens. Se ajusta al medir (S-06, S12).
- Si algún día se resume, el resumen no puede vivir en el estado que lee la pantalla, ni pasar por un `HumanMessage`.

## Cómo se verifica
El escenario 21, en `assistant-loop.contract.ts`, en los dos bucles, y en `conversation.test.ts` para la pantalla. `npm run check` los ejecuta.
