# ADR-0018 · El bucle del asistente se construye con LangGraph, mediante `createAgent`

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0027](0027-asistente-en-workers.md) |
| Fecha | 2026-12-08 |
| Sesión | S10 |

## Contexto
El [asistente](../../specs/asistente-reglamento.md) llama al modelo, ejecuta las herramientas que pide y repite. Después necesitará guardar la conversación y pausar para pedir aprobación (S11), y hay que poder cambiar de proveedor de modelo (B-11).

## Decisión
- El bucle es un grafo de `@langchain/langgraph`. Los mensajes, las herramientas y el modelo usan las interfaces de `@langchain/core`.
- La aplicación usa `createAgent`, de `langchain`, que arma el grafo. Nuestras reglas se le añaden con middleware.
- La versión armada a mano con `StateGraph` se conserva como referencia y no se usa en la web.
- El modelo se elige con `ASSISTANT_MODEL` (`proveedor:modelo`) e `initChatModel`. Cada proveedor es un paquete: hoy, `@langchain/anthropic`, `@langchain/xai`, `@langchain/google-genai` y `@langchain/ollama`. Uno local (Ollama) permite probar sin gastar ni enviar datos fuera.
- Las herramientas del sitio llegan por MCP, con `@langchain/mcp-adapters`: cada pregunta de la administración arranca `site-inspector` y lo cierra al terminar. Solo pasan las de una lista de permitidas.
- Toda versión del bucle cumple el tipo `AssistantLoop` y pasa `assistant-loop.contract.ts`.
- Lo que no puede fallar lo impone el código (quién busca, cuántas vueltas, cuándo se corta), no las instrucciones.
- Los tests usan el modelo simulado de `@langchain/core/testing`. Ni los commits ni la CI necesitan una llave.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Un `while` propio | Basta para esta sesión, pero habría que escribir a mano la persistencia y las pausas de la S11 |
| `StateGraph` a mano en la web | Da más control sobre el flujo, pero el nuestro es el estándar. El resumen y la aprobación (S11) y los controles (S12) ya existen como middleware de `createAgent` |
| `@anthropic-ai/sdk`, que ya usamos | Ata el bucle a un proveedor (B-11) |

## Consecuencias
- Arrancar un proceso en cada pregunta de la administración es sencillo, pero no sirve tal cual en Vercel (P-04 de la spec).
- Guardar y reanudar el estado ya vienen resueltos.
- `createAgent` decide cosas sin avisar: por defecto, cuenta al modelo cualquier fallo de una herramienta, y este respondería sin buscar. El contrato lo vigila, también al actualizar.
- `src/assistant/` depende de LangChain: a diferencia del resto del dominio, no es puro. Los reglamentos y su búsqueda siguen sin conocerlo.
- LangChain puede enviar trazas a LangSmith si se activan sus variables de entorno. No se activan antes de la S12: incluirían las preguntas (B-14).

## Nota (S11, 2026-12-09)
La aprobación humana (B-18 a B-21 de la spec) solo existe en el bucle con `createAgent`, que crea una tarea por cada herramienta pedida: dos retiros en una vuelta dan dos pausas a la vez. El de `StateGraph` ejecuta todas en un nodo, y sus pausas saldrían de una en una. Como no se usa en la web, no tiene `withdraw_article`, y sus escenarios no están en el contrato común.

## Cómo se verifica
`npm run check` ejecuta el contrato. Que las variables de LangSmith sigan sin activarse no lo comprueba nada.
