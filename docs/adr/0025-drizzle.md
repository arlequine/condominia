# ADR-0025 · Los adaptadores consultan con Drizzle, con una transacción por operación

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 2 |

Reemplaza al [ADR-0011](0011-adaptadores-pg.md), que descartaba un ORM.

## Contexto
Los adaptadores escribían el SQL como texto y declaraban a mano el tipo de cada fila. Si una columna cambiaba, el código compilaba igual y fallaba al ejecutarse. El producto ya tiene once tablas: el motivo para no usar un ORM, «unas pocas consultas», ya no se cumple.

## Decisión
- Los adaptadores consultan con `drizzle-orm`, sobre las conexiones de `pg`. Las tablas están declaradas en `src/postgres/schema.ts`.
- **Lo que no cambia del ADR-0011:** cada operación recibe `Transact` y lo hace todo dentro de una transacción, y `asUser` fija el usuario antes de consultar. Los tests de integración siguen aparte.
- **Los errores salen sin los parámetros.** Drizzle los escribe en el mensaje de sus errores, y ahí van correos, preguntas y hashes de códigos. `poolTransact` lanza el error original de Postgres.
- **SQL a mano, con `sql`, donde Drizzle no llega:**
  - las funciones de `private`, el operador de pgvector y las expresiones de los listados;
  - las altas en `rule_articles` y `assistant_threads`. `db.insert` nombra todas las columnas, y la app solo tiene permiso sobre algunas. Los permisos no se amplían para acomodar a la librería.
- **Las migraciones siguen en `supabase/migrations/`.** `drizzle-kit` llega cuando se quite Supabase, para no tener dos sistemas que cambien el esquema a la vez.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Seguir con SQL como texto | Los tipos de las filas son una promesa que nadie comprueba |
| Prisma | Su propio lenguaje de esquema, y fijar el usuario de RLS en cada transacción es más indirecto |
| `drizzle-orm` 1.0 | Todavía es una versión candidata |
| Declarar también claves, restricciones y políticas | Hoy no las usa ninguna consulta. Harán falta con `drizzle-kit` |

## Consecuencias
- Renombrar una columna en `schema.ts` rompe la compilación de todo lo que la usa.
- El esquema está escrito dos veces, en las migraciones y en `schema.ts`. Una prueba las compara.
- `saveChunks` hace dos sentencias en lugar de una. El bloqueo de la fila sigue impidiendo que dos indexaciones se mezclen.
- Las tablas se nombran sin `public.`: dependen del `search_path` de la conexión.

## Cómo se verifica
- `schema.integration.test.ts`: cada tabla y columna, con su tipo y si admite nulos, es la de la base.
- `database.integration.test.ts`: un error no contiene los parámetros de su consulta.
- Los mismos contratos y pruebas de concurrencia que antes, con `pnpm run test:integration`. Corren en la CI, no en cada commit.
