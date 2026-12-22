# ADR-0031 · La web es una aplicación de Vue que corre en el navegador y solo habla con la API

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0022](0022-cloudflare-workers.md) |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 5 |

Reemplaza al [ADR-0013](0013-web-con-nextjs.md).

## Contexto
Desde el [ADR-0023](0023-api-con-hono.md) hay una API con todo lo que la web necesita. Todas las pantallas están detrás de una sesión: no hay nada que un buscador deba leer ni páginas que compartir. Pintarlas en el servidor obligaría a mantener dos caminos a los datos.

## Decisión
- **La web** usa `vue` y `vue-router`, en `src/client/`, con `<script setup>`. Compila con Vite y `@vitejs/plugin-vue` a archivos estáticos.
- **Los datos** llegan solo por `/v1`, con el cliente tipado de Hono: si una ruta cambia su respuesta, la web deja de compilar.
- **El navegador no autoriza.** Qué ve y qué puede hacer cada quien lo decide la API en cada petición. El menú solo evita ofrecer enlaces que no funcionarían.
- **Nada del servidor llega al navegador.** Una regla de Oxlint impide que `src/client/` y `src/ui/` importen de `src/api/`, `src/server/` o un adaptador algo que no sean tipos. Un plugin de `vite.config.ts` lo repite con todo lo que entra en la compilación, también a través de otros archivos.
- **Los tipos** los revisa `vue-tsc`, porque `tsc` no lee los `.vue`.
- **El servidor** es, hasta la pieza 6, un programa pequeño en `src/server/main.ts` que da la API y los archivos. Usa `@hono/node-server`, que se quitará al pasar a Cloudflare Workers. En desarrollo, `vp dev` hace los dos papeles.
- **Se quitan** `next`, `react`, `react-dom` y `server-only`.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Nuxt | Es la forma de pintar Vue en un servidor, que aquí no aporta nada |
| Pinia o TanStack Query | Lo que se comparte entre pantallas es quién ha entrado. Cada pantalla lee lo suyo con una función de 40 líneas |
| Los cargadores de datos de `vue-router` | Siguen siendo experimentales |
| Cargar cada pantalla por separado | Todo el JavaScript pesa 65 KB comprimido; partirlo añade esperas al navegar |

## Consecuencias
- El JavaScript baja de 218 KB a 65 KB comprimidos. A cambio, la primera pantalla espera a que cargue y a dos respuestas de la API.
- Sin JavaScript no hay web. Antes se podía iniciar sesión.
- La dirección de una pantalla prohibida responde 200 y muestra «No tienes permiso»; el 403 lo da la API.
- El navegador recibe en JSON lo que antes venía dentro del HTML. Un dato de más en una respuesta es una fuga, aunque ninguna pantalla lo muestre.
- `src/server/from-socket.ts` pone la dirección de quien llama, como hacía Next.js: de ella depende el límite de intentos de inicio de sesión.

## Cómo se verifica
- Los 36 E2E de antes. Los de aislamiento leían el HTML; ahora revisan el HTML y todas las respuestas de `/v1`.
- `src/client/*.test.ts`: errores de la API, respuestas que llegan tarde y envío de formularios.
- `pnpm run build` falla si entra código del servidor.
