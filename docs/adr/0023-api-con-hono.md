# ADR-0023 · El navegador lee y escribe a través de una API propia, con Hono, en `/v1`

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 4 |

Enmienda el [ADR-0013](0013-web-con-nextjs.md), que descartó una API porque nadie más la usaría. Ahora la usarán la web nueva, que corre en el navegador, y una app móvil.

## Contexto
La web pasará de Next.js a Vue en el navegador, publicada en Cloudflare Workers. Sin servidor que pinte las páginas, alguien tiene que leer la base en nombre de cada persona.

Antes de construirla se probó en un Worker local lo que más riesgo tenía. La sesión, RLS y el asistente funcionan, también al pausar una pregunta y reanudarla en otra petición. Aparecieron tres condiciones, que resuelve la pieza 6:
- **Un pool por petición.** Un Worker no puede usar en una petición la conexión que abrió otra.
- **`interrupt()` falla sin aviso previo:** el empaquetador elige la versión de LangGraph para navegador, que no activa `AsyncLocalStorage`. Basta con `AsyncLocalStorageProviderSingleton.initializeGlobalInstance(new AsyncLocalStorage())` al arrancar.
- **`initChatModel` no encuentra a los proveedores:** hay que importarlos por su nombre.

## Decisión
- **La API usa `hono`**, en `src/api/`, y `@hono/zod-validator` para la forma de lo que recibe. Su contrato es [`specs/api.md`](../../specs/api.md).
- **Una ruta no tiene reglas:** lee, llama a un caso de uso o a una consulta, y traduce el resultado a HTTP. Qué ve cada quien lo decide RLS.
- **No sabe quién la sirve.** `createApi` recibe una función que da sus servicios en cada petición. Hoy la monta Next.js, en `src/app/v1/`; después, el Worker, sin cambiar las rutas.
- **La sesión sigue en la cookie.** Contra otros sitios: `SameSite=Lax`, comprobación del origen en los formularios y ningún permiso de CORS.
- **Las páginas y los formularios de React no se pasan a la API.** Desaparecen en la pieza 5, y convertirlos sería trabajo para tirar. Solo la usa el asistente, que ya llamaba a una ruta.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Rutas de Next.js | Desaparecen con Next.js |
| Express o Fastify | Están hechos para Node; Hono usa `Request` y `Response`, que es lo que da un Worker |
| tRPC | La app móvil dependería de su cliente. Hono también da un cliente tipado, sobre HTTP normal |
| GraphQL | Una sola web con pocas pantallas no lo necesita |

## Consecuencias
- Hasta la pieza 5 hay dos caminos a los mismos casos de uso: las Server Actions y la API. Las reglas no se repiten; la traducción a mensajes, sí.
- La API no la recorre ningún E2E, salvo el asistente, hasta que la use la web nueva.
- Un cliente puede recibir ahora 401, 403 o 503, y tiene que saber mostrarlos.

## Cómo se verifica
- `src/api/api.integration.test.ts`: los 12 escenarios de la spec, con sesiones y base reales.
- `e2e/assistant.spec.ts`: el asistente a través de la API.
- La prueba en el Worker se hizo a mano. **Hasta la pieza 6, nada falla si algo deja de funcionar ahí.**
