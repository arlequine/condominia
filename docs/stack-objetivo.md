# Stack objetivo

> **Todavía no está en uso.** Es el stack al que migra CondominIA. Lo que está instalado hoy está en [`stack.md`](stack.md), y es lo que vale hasta que cada pieza se migre.

Qué usará CondominIA, para qué y qué no usar en su lugar.

Es un índice: los porqués estarán en los [ADR](adr/README.md); los marcados como «nuevo» aún no están escritos. El front es una app Vue que corre en el navegador (`src/client/`) y el back, una API (`src/api/`): los dos se publicarán en **un solo Worker** de Cloudflare.

## Base común

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Lenguaje | `typescript` 6, en modo estricto, y `vue-tsc` | Todo el código; `vue-tsc` revisa los tipos, también en los `.vue` | TypeScript 7 hasta que `vue-tsc` estable lo admita; `tsc` para revisar tipos, porque no lee los `.vue` | [0031](adr/0031-web-con-vue.md) |
| Paquetes | pnpm, con versiones exactas | Instalar dependencias, con 24 h de espera por versión nueva | npm; rangos `^` | [0021](adr/0021-pnpm-y-vite-plus.md) |
| Toolchain | `vite-plus` | Compilar, lint (Oxlint), formato (Oxfmt) y tareas, con `vp` | ESLint, Prettier, Biome | [0021](adr/0021-pnpm-y-vite-plus.md) |
| Validación | `zod` y `@hono/zod-validator` | Datos que llegan de fuera: peticiones a la API, `tools/`, las respuestas de Voyage y lo que pide el modelo a sus herramientas | Interpretar texto libre de un modelo; validadores propios | [0008](adr/0008-revisor-de-excepciones.md) |

## Plataforma

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Hosting | Cloudflare Workers y Static Assets, con `wrangler` y `@cloudflare/vite-plugin` | La API y los archivos del front, en local, dev, stage y prod | Vercel; contenedores para la app; subprocesos o disco en el Worker | [0022](adr/0022-cloudflare-workers.md) |
| Tareas programadas | Cron Triggers | Borrar las conversaciones a los 90 días | Un servicio de cron externo | [0022](adr/0022-cloudflare-workers.md) |
| Secretos | GitHub Environments: dev, stage y prod | Llaves y conexiones; en local, `.dev.vars` | Infisical; secretos en `wrangler.jsonc` | [0022](adr/0022-cloudflare-workers.md) |
| Correo | API de Resend, con fetch | Invitaciones y recuperación de contraseña | Enviar correos reales en local | [0022](adr/0022-cloudflare-workers.md) |

## Backend

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| API | `hono` | Leer y escribir desde `/v1`; sirve a la web y a la futura app móvil | Server Actions; reglas de negocio en una ruta | [0023](adr/0023-api-con-hono.md) |
| Frontera con el navegador | Regla de Oxlint | Que falle el lint si `src/client/` importa de la API algo que no sean tipos | `server-only`, que es de Next.js | [0031](adr/0031-web-con-vue.md) |
| Base de datos | PostgreSQL 18: Neon en la nube, Docker en local | Datos, con una rama por entorno | Supabase; D1; compartir la base con otro producto | [0024](adr/0024-postgresql-18.md); la nube, en [0022](adr/0022-cloudflare-workers.md) |
| Conexión | Hyperdrive, con la caché apagada, y `pg` | Reutilizar conexiones desde el Worker | La caché de Hyperdrive: lo que ve cada quien depende de RLS | [0022](adr/0022-cloudflare-workers.md) |
| Acceso a datos | `drizzle-orm` | Consultas tipadas, con una transacción por operación | Consultar fuera de `transactAs(userId)`; `drizzle-kit push` | [0025](adr/0025-drizzle.md) |
| Migraciones | `drizzle-kit` | Generar SQL solo aditivo, revisado por un guard en la CI; RLS y funciones, en migraciones SQL a mano | La CLI de Supabase; editar una migración ya aplicada | [0024](adr/0024-postgresql-18.md) |
| Aislamiento | RLS, con un rol propio | Que `condominia_app`, el rol de la app, no vea datos ajenos | `auth.uid()`, que es de Supabase; conectarse con un usuario que se salte RLS | [0012](adr/0012-rls-con-rol-propio.md), enmendado por [0026](adr/0026-sesion-con-better-auth.md) |
| Sesión | `better-auth` | Identificar a residentes, guardias y administración, solo por invitación; los usuarios viven en nuestra base | Cloudflare Access para usuarios finales; registro abierto; decidir permisos con él | [0026](adr/0026-sesion-con-better-auth.md) |
| Vectores | pgvector, extensión de PostgreSQL | Buscar en los reglamentos por su significado | Un índice vectorial: con RLS, descarta resultados válidos | — |
| Embeddings | API de Voyage AI, con fetch | Convertir textos en vectores | El SDK de Voyage | [0017](adr/0017-embeddings-voyage.md) |
| Modelo del asistente | `@langchain/anthropic`, `@langchain/xai`, `@langchain/google-genai` y `@langchain/ollama` | Claude, Grok, Gemini o, solo en local, un modelo propio, elegido con `ASSISTANT_MODEL` | `initChatModel`: en Workers no encuentra los proveedores; importar el paquete de un proveedor fuera de `model.ts`; Ollama en un entorno desplegado | [0018](adr/0018-bucle-con-langgraph.md), enmendado por [0027](adr/0027-asistente-en-workers.md) |
| Asistente | `langchain`, `@langchain/langgraph`, `@langchain/core` y `@langchain/mcp-adapters` | El bucle, las herramientas (también las de un servidor MCP por HTTP) y el modelo, en `src/assistant/` | El SDK de un proveedor; LangChain fuera de `src/assistant/`; MCP por stdio desde el Worker | [0018](adr/0018-bucle-con-langgraph.md), enmendado por [0027](adr/0027-asistente-en-workers.md) |
| Memoria del asistente | `@langchain/langgraph-checkpoint-postgres` | Guarda cada conversación en el esquema `assistant_memory`, cuyas tablas crea una migración | Llamar a su `setup()` fuera de su test; abrir una conversación sin pasar por `assistant_threads` (B-15) | [0020](adr/0020-memoria-con-postgressaver.md) |

## Frontend

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Interfaz | `vue` y `@vitejs/plugin-vue` | Pantallas, en `src/client/`, con script setup en TypeScript y sin render en el servidor | React, Next.js, Nuxt; la Options API | [0031](adr/0031-web-con-vue.md) |
| Rutas y carga de datos | `vue-router` | Navegar; leer y escribir con funciones propias que llaman a la API con el cliente tipado de Hono | Sus cargadores de datos, que son experimentales; autorizar en el navegador | [0031](adr/0031-web-con-vue.md) |
| Estilos | SCSS Modules, con `sass-embedded` | Estilos de cada componente, en su `<style module lang="scss">`, con los colores de los tokens (variables CSS) | Tailwind; colores literales fuera de los tokens; estilos sin `module` | [0030](adr/0030-scss-modules-y-reka-ui.md), reemplaza a [0014](adr/0014-design-system.md) |
| Componentes | Propios, en `src/ui/` | Toda la interfaz; las variantes, con atributos `data-*` | Shadcn; una librería con estilos, como Vuetify o PrimeVue; piezas propias en una pantalla | [0030](adr/0030-scss-modules-y-reka-ui.md) |
| Piezas de los componentes | `reka-ui` y `@lucide/vue` | Comportamiento accesible, sin estilos, e iconos | Importar `reka-ui` desde una pantalla; su `Select`, en lugar del nativo | [0030](adr/0030-scss-modules-y-reka-ui.md) |
| Tema | Cookie, aplicada antes de pintar la página | Claro u oscuro | `localStorage` | [0030](adr/0030-scss-modules-y-reka-ui.md) |
| Catálogo | `storybook`, `@storybook/vue3-vite` y `@storybook/addon-a11y` | Ver cada componente y sus estados | Una página `/catalogo`; Markdown con capturas | [0015](adr/0015-storybook.md) |

## Pruebas

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Tests y cobertura | `vitest` y `@vitest/coverage-v8` | El dominio, con los umbrales de cobertura de hoy | Jest, `node:test` | [0001](adr/0001-vitest.md) |
| Aserciones | La función expect de Vitest | Comprobar resultados | El módulo assert de Node en tests nuevos | [0028](adr/0028-pruebas-en-workerd.md) |
| Integración | `@cloudflare/vitest-plugin` | La API y los adaptadores dentro de workerd, contra un PostgreSQL real | Simular la base | [0028](adr/0028-pruebas-en-workerd.md) |
| Mutantes | `@stryker-mutator/core` y `@stryker-mutator/vitest-runner` | Saber si los tests comprueban algo; mínimo, 85 % | La cobertura como prueba | [0002](adr/0002-mutation-testing.md) |
| Base de datos | pgTAP, en Docker | Esquema y RLS | La CLI de Supabase | [0012](adr/0012-rls-con-rol-propio.md) |
| E2E | `@playwright/test` | Flujos principales en un navegador, contra el build | El servidor de desarrollo | [0016](adr/0016-e2e-playwright.md) |

## CI y seguridad

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Guardarraíles | G2 y G3, en GitHub Actions | Suite en verde, y un ADR por cada dependencia | Saltarse un hook con `--no-verify` | [0007](adr/0007-guardarrailes-en-ci.md) |
| Seguridad | gitleaks, actionlint, zizmor y Dependabot | Secretos filtrados y workflows inseguros | Actions que no estén fijadas por SHA | [0029](adr/0029-seguridad-en-ci.md) |
| Hooks de git | Vite+ | Formato y lint antes del commit; suite completa y E2E antes del push | La suite completa en cada commit | Sin decidir: hoy vale [0009](adr/0009-cada-commit-en-verde.md) |

## Herramientas del harness

Viven en `tools/` y `evals/`: no forman parte de la app y corren en Node, no en el Worker.

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Servidor MCP | `@modelcontextprotocol/sdk` | `site-inspector`: por stdio para el agente de código, por HTTP para el asistente | Lanzarlo como subproceso desde la app | [0005](adr/0005-mcp-site-inspector.md), enmendado por [0027](adr/0027-asistente-en-workers.md) |
| Lectura de sitios | `parse5` y `fast-xml-parser` | HTML y sitemap | Expresiones regulares para el XML | [0005](adr/0005-mcp-site-inspector.md) |
| Modelo | `@anthropic-ai/sdk` | Revisor de excepciones de G3 | `claude-code-action` | [0008](adr/0008-revisor-de-excepciones.md) |

## Cómo se usa durante la migración

- **Al migrar una pieza:** en el mismo PR se instala su dependencia, se actualiza su fila en `stack.md` y se escribe el ADR que pide G3.
- **Al terminar:** `stack.md` dice lo mismo que este documento, y este se borra.
