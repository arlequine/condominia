# ADR-0011 · Los adaptadores hablan con Postgres mediante `pg`, con una transacción por operación

| Campo | Valor |
|---|---|
| Estado | Reemplazado por [ADR-0025](0025-drizzle.md) |
| Fecha | 2026-12-07 |
| Sesión | S7 |

## Contexto
Cada alta se guarda con su registro de auditoría, o no se guarda ninguno de los dos (R-16 de HU-01, R-13 de HU-02). `supabase-js` hace cada escritura en una petición HTTP distinta: no puede agruparlas.

## Decisión
- Los adaptadores usan `pg` (con `@types/pg`) y SQL escrito a mano.
- Reciben una función `Transact` y hacen todo dentro de ella, también las lecturas. Es el punto donde se podrá fijar el usuario de cada consulta para RLS.
- Sus tests (`*.integration.test.ts`) corren aparte, con `npm run test:integration`. `npm run check` sigue funcionando sin Docker, porque lo ejecuta cada commit.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| `supabase-js` con funciones SQL (`rpc`) | Movería parte de la lógica a la base |
| Un ORM | Otra capa que aprender para unas pocas consultas, y otro dueño del esquema además de las migraciones |
| Tests de integración dentro de `npm run check` | Ningún commit se podría hacer sin Docker |

## Consecuencias
- Los conflictos de unicidad de Postgres se traducen a los `Result` del puerto. Cualquier otro error se lanza.
- La conexión usa el rol `postgres`, que se salta RLS. Cómo se evita está en el [ADR-0012](0012-rls-con-rol-propio.md).
- El código de `src/**/postgres/` sale de la cobertura y de Stryker de la suite principal. Su cobertura la exige la de integración.
- **Un commit puede romper los adaptadores:** se ve en el PR, donde la CI corre estos tests, no antes.

## Cómo se verifica
`npm run test:integration`: los mismos contratos que pasa la versión en memoria, más pruebas de concurrencia con transacciones reales.
