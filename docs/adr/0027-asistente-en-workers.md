# ADR-0027 · El asistente se adapta a un Worker: proveedores por su nombre, contexto explícito y MCP por HTTP

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 6 |

Enmienda el [ADR-0018](0018-bucle-con-langgraph.md) y el [ADR-0005](0005-mcp-site-inspector.md).

## Contexto
Dentro de un Worker, el asistente fallaba en tres sitios que en Node funcionan.

## Decisión
- **`src/assistant/model.ts` importa cada proveedor por su nombre**, en lugar de usar `initChatModel`, que busca el paquete mientras se ejecuta. `ASSISTANT_MODEL` sigue igual, y solo se carga el proveedor elegido.
- **`src/assistant/async-context.ts` activa `AsyncLocalStorage`** para LangGraph. Sin él, `interrupt()` no sabe qué está pausando y ninguna aprobación funciona. LangGraph solo lo hace solo en Node; en un Worker se empaqueta su versión para navegador.
- **`site-inspector` también se sirve por HTTP** (`pnpm run site-inspector`), y el asistente se conecta a `SITE_INSPECTOR_URL`. Claude Code sigue usando stdio, con las mismas herramientas.
- **Ese servidor solo admite programas de esta máquina:** escucha en `127.0.0.1` y rechaza otro `Host` y cualquier petición con `Origin`, que es como llegaría una página abierta en el navegador.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Dejar solo un proveedor | Cambiar de modelo por configuración es B-11 de la spec |
| Quitar las herramientas del sitio | Son parte de lo que la administración puede hacer (B-02) |
| Llevar `site-inspector` al Worker | Lee una carpeta, y un Worker no tiene disco |

## Consecuencias
- Un proveedor nuevo es una línea en `model.ts`, además de su paquete.
- Para consultar el sitio en local hay que arrancar `site-inspector`. Sin él, el asistente lo dice y sigue (B-07).
- Publicado, el asistente no tendrá sitio: falta decidir dónde corre `site-inspector` y con qué autenticación (P-04 de la spec).

## Cómo se verifica
- `approvals.integration.test.ts` y `model.test.ts` corren dentro de workerd. Sin `async-context.ts`, el primero falla.
- `tools/site-inspector/http.test.ts` y `toolbox.test.ts`, con el servidor real por HTTP.
- A mano, en el Worker compilado y con un modelo simulado: consultar el sitio, y pausar, aprobar y retirar un artículo.
