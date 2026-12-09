# ADR-0018 · El bucle del asistente se construye con LangGraph

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-08 |
| Sesión | S10 |

## Contexto
El [asistente](../../specs/asistente-reglamento.md) llama al modelo, ejecuta las herramientas que pide y repite. Después necesitará guardar la conversación y pausar para pedir aprobación (S11), y hay que poder cambiar de proveedor de modelo (B-11).

## Decisión
- El bucle es un grafo de `@langchain/langgraph`. Los mensajes, las herramientas y el modelo usan las interfaces de `@langchain/core`.
- Hay dos versiones: una armada a mano con `StateGraph` y otra con `createAgent`, de `langchain`, que arma el grafo.
- Toda versión del bucle cumple el tipo `AssistantLoop` y pasa `assistant-loop.contract.ts`.
- Lo que no puede fallar lo impone el código (quién busca, cuántas vueltas, cuándo se corta), no las instrucciones.
- Los tests usan el modelo simulado de `@langchain/core/testing`. Ni los commits ni la CI necesitan una llave.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Un `while` propio | Basta para esta sesión, pero habría que escribir a mano la persistencia y las pausas de la S11 |
| `@anthropic-ai/sdk`, que ya usamos | Ata el bucle a un proveedor (B-11) |

## Consecuencias
- Guardar y reanudar el estado ya vienen resueltos.
- `src/assistant/` depende de LangChain: a diferencia del resto del dominio, no es puro. Los reglamentos y su búsqueda siguen sin conocerlo.
- LangChain puede enviar trazas a LangSmith si se activan sus variables de entorno. No se activan antes de la S12: incluirían las preguntas (B-14).

## Cómo se verifica
`npm run check` ejecuta el contrato. Que las variables de LangSmith sigan sin activarse no lo comprueba nada.
