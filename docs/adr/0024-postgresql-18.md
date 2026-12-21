# ADR-0024 · La base es PostgreSQL 18 sin Supabase, con migraciones de `drizzle-kit`

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 3 |

Reemplaza al [ADR-0010](0010-supabase-local.md).

## Contexto
De Supabase usábamos dos cosas: PostgreSQL y saber quién pregunta. Lo demás eran once contenedores en cada equipo y una API pública a las tablas que tuvimos que cerrar (RNF-05 A-07). La identidad pasa a better-auth ([ADR-0026](0026-sesion-con-better-auth.md)), así que queda PostgreSQL.

## Decisión
- **En local y en la CI, un contenedor:** PostgreSQL 18 con pgvector y pgTAP (`database/Dockerfile`). Lo maneja `database/db.sh`, con `pnpm run db:start`, `db:reset` y `db:migrate`. No acepta una dirección: no puede borrar otra base.
- **Las migraciones las crea `drizzle-kit`**, en `database/migrations/`. Las tablas se generan desde `src/postgres/schema.ts`, que ahora declara también claves, restricciones e índices. Roles, permisos, políticas y funciones se escriben a mano, con `drizzle-kit generate --custom`.
- **Las migraciones solo añaden.** Mientras se despliega, la versión anterior sigue en marcha. La CI rechaza las que borran o cambian lo que hay, y cualquier cambio a una ya fusionada (`tools/guardrails/migrations/`). Una excepción se declara en el PR: «Migración no aditiva: motivo».
- **Se empieza de cero:** cuatro migraciones reemplazan a las siete de Supabase, que nombraban sus esquemas y roles. Es la única vez, y se puede porque ninguna base desplegada las tiene aplicadas.
- Salen `supabase`, `@supabase/ssr` y `@supabase/supabase-js`.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Conservar las siete migraciones sobre un esquema `auth` imitado | Una base nueva cargaría para siempre con roles que no existen |
| `drizzle-kit push` | Cambia la base sin dejar un archivo que revisar |
| Docker Compose | Es un solo contenedor, y Compose no viene en todas las instalaciones de Docker |
| Guardar RLS en `schema.ts` | Las funciones que usan las políticas no se pueden declarar ahí: quedaría partido en dos sitios |

## Consecuencias
- `db:reset` tarda unos segundos.
- **Una columna nueva se declara en `schema.ts`** y se genera su migración: `pnpm exec drizzle-kit generate --name que-cambia`. Una tabla nueva nace sin permisos ni RLS: necesita también una migración a mano, y una prueba pgTAP falla si falta.
- `drizzle-kit` trae dependencias obsoletas (`@esbuild-kit/*`). Solo se usa al desarrollar.
- Dónde vivirá la base desplegada (Neon) se decide con el despliegue.

## Cómo se verifica
- Al migrar se compararon las dos bases, objeto por objeto: columnas, restricciones, índices, políticas, permisos, funciones y disparadores. De 348, solo cambió `private.user_id()`.
- `pnpm run db:check`: `schema.ts` no tiene cambios sin migración. `schema.integration.test.ts`: columnas, restricciones e índices son los de la base.
- `pnpm run test:db`, y las pruebas del control de migraciones.
