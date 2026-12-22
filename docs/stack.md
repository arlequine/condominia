# Stack

Qué usa CondominIA, para qué y qué no usar en su lugar. Léelo antes de añadir una dependencia o elegir una tecnología.

Es un índice: las versiones están en [`package.json`](../package.json), los porqués en los [ADR](adr/README.md) y cómo encajan las piezas en [`arquitectura.md`](arquitectura.md). El front y el back son **una sola app** Next.js.

## Base común

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Lenguaje | `typescript` 6, sobre Node | Todo el código, en modo estricto | TypeScript 7, hasta que `vue-tsc` lo admita | [0021](adr/0021-pnpm-y-vite-plus.md) |
| Paquetes | pnpm, con versiones exactas | Instalar dependencias, con 24 h de espera por versión nueva | npm; rangos `^` | [0021](adr/0021-pnpm-y-vite-plus.md) |
| Lint y formato | `vite-plus` | `vp lint` (Oxlint) y `vp fmt` (Oxfmt) | ESLint, Prettier, Biome | [0021](adr/0021-pnpm-y-vite-plus.md) |
| Validación | `zod` y `@hono/zod-validator` | Datos que llegan de fuera: peticiones a la API, `tools/`, las respuestas de Voyage y lo que pide el modelo a sus herramientas | Interpretar texto libre de un modelo | [0008](adr/0008-revisor-de-excepciones.md) |

## Backend

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| API | `hono` | Leer y escribir desde `/v1`, en `src/api/`. Hoy la usa el asistente; la usará toda la web nueva | Server Actions nuevas; reglas de negocio en una ruta | [0023](adr/0023-api-con-hono.md) |
| Servidor | `next` | Servir la API y, hasta que llegue la web nueva, las páginas y sus formularios | Añadirle pantallas | [0013](adr/0013-web-con-nextjs.md) |
| Frontera con el navegador | `server-only` | Que la compilación falle si un Client Component importa credenciales | — | [0013](adr/0013-web-con-nextjs.md) |
| Base de datos | PostgreSQL 18, en Docker | Datos. Se maneja con `db:start` y `db:reset` | Supabase; compartir la base con otro producto | [0024](adr/0024-postgresql-18.md) |
| Acceso a datos | `drizzle-orm`, sobre `pg` | Consultas tipadas, con una transacción por operación | Consultar fuera de `transactAs(userId)`; `drizzle-kit push` | [0025](adr/0025-drizzle.md) |
| Migraciones | `drizzle-kit` | Generar las de tablas; roles, RLS y funciones, a mano. Solo añaden | Editar una ya fusionada | [0024](adr/0024-postgresql-18.md) |
| Aislamiento | RLS, con dos roles propios | Que `condominia_app` no vea datos ajenos, y que `condominia_server`, la conexión, no vea ninguno | Conectarse con el dueño de las tablas | [0012](adr/0012-rls-con-rol-propio.md), [0026](adr/0026-sesion-con-better-auth.md) |
| Vectores | pgvector, extensión de PostgreSQL | Buscar en los reglamentos por su significado | Un índice vectorial: con RLS, descarta resultados válidos | — |
| Embeddings | API de Voyage AI, con fetch | Convertir textos en vectores | El SDK de Voyage | [0017](adr/0017-embeddings-voyage.md) |
| Modelo del asistente | `@langchain/anthropic`, `@langchain/xai`, `@langchain/google-genai` y `@langchain/ollama` | Claude, Grok, Gemini o un modelo local, elegido con `ASSISTANT_MODEL` e `initChatModel` | Importar el paquete de un proveedor fuera de `model.ts` | [0018](adr/0018-bucle-con-langgraph.md) |
| Asistente | `langchain`, `@langchain/langgraph`, `@langchain/core` y `@langchain/mcp-adapters` | El bucle, las herramientas (también las de un servidor MCP) y el modelo, en `src/assistant/` | El SDK de un proveedor; LangChain fuera de `src/assistant/` | [0018](adr/0018-bucle-con-langgraph.md) |
| Memoria del asistente | `@langchain/langgraph-checkpoint-postgres` | Guarda cada conversación en el esquema `assistant_memory`, cuyas tablas crea la migración `0003_assistant_memory.sql` | Llamar a su `setup()` fuera de su test; abrir una conversación sin pasar por `assistant_threads` (B-15) | [0020](adr/0020-memoria-con-postgressaver.md) |
| Sesión | `better-auth` | Identificar a las personas, solo en el servidor; los usuarios viven en nuestra base | Registro abierto; decidir permisos con él; `auth.api.signInEmail`, que no cuenta los intentos | [0026](adr/0026-sesion-con-better-auth.md) |

## Frontend

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Interfaz | `react` y `react-dom` | Pantallas, en `src/app/` | — | [0013](adr/0013-web-con-nextjs.md) |
| Estilos | `tailwindcss` y `@tailwindcss/postcss` | Clases, con los colores de los tokens | Colores sueltos, como `red-600` | [0014](adr/0014-design-system.md) |
| Componentes | Shadcn/UI | Toda la interfaz, copiado en `src/ui/` | MUI, Mantine; piezas propias en una pantalla | [0014](adr/0014-design-system.md) |
| Piezas de los componentes | `radix-ui`, `class-variance-authority`, `cn` y `lucide-react` | Accesibilidad, variantes, clases e iconos | Importar `radix-ui` desde una pantalla; el `Select` de Radix | [0014](adr/0014-design-system.md) |
| Tema | Cookie y Server Action | Claro u oscuro | `next-themes`, `localStorage` | [0014](adr/0014-design-system.md) |
| Catálogo | `storybook`, `@storybook/nextjs-vite` y `@storybook/addon-a11y` | Ver cada componente y sus estados | Una página `/catalogo`; Markdown con capturas | [0015](adr/0015-storybook.md) |

## Pruebas

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Tests y cobertura | `vitest` y `@vitest/coverage-v8` | `pnpm run check` | Jest, `node:test` | [0001](adr/0001-vitest.md) |
| Aserciones | El módulo assert/strict de Node | Comprobar resultados | `expect` de Vitest | [0001](adr/0001-vitest.md) |
| Mutantes | `@stryker-mutator/core` y `@stryker-mutator/vitest-runner` | Saber si los tests comprueban algo | La cobertura como prueba | [0002](adr/0002-mutation-testing.md) |
| Base de datos | pgTAP | Esquema y RLS | — | [0012](adr/0012-rls-con-rol-propio.md) |
| E2E | `@playwright/test` | Flujos principales en un navegador | `next dev` como servidor de pruebas | [0016](adr/0016-e2e-playwright.md) |

## Herramientas del harness

Viven en `tools/` y `evals/`: no forman parte de la app.

| Capa | Usamos | Para qué | No usar | Decisión |
|---|---|---|---|---|
| Servidor MCP | `@modelcontextprotocol/sdk` | `site-inspector`, por stdio | Transporte HTTP | [0005](adr/0005-mcp-site-inspector.md) |
| Lectura de sitios | `parse5` y `fast-xml-parser` | HTML y sitemap | Expresiones regulares para el XML | [0005](adr/0005-mcp-site-inspector.md) |
| Modelo | `@anthropic-ai/sdk` | Revisor de excepciones de G3 | `claude-code-action` | [0008](adr/0008-revisor-de-excepciones.md) |

## Cómo se mantiene

- **Al añadir o quitar una dependencia:** actualiza su fila y escribe el ADR que pide G3, en el mismo PR.
- **En la columna «Usamos»**, los nombres de paquete van entre comillas invertidas, y solo ellos. `src/stack.test.ts` los compara con `package.json` (menos los `@types/*`) y falla si no coinciden.
- **Solo lo que ya está instalado:** lo planificado vive en su spec o en un ADR propuesto.
