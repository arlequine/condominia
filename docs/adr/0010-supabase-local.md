# ADR-0010 · Supabase corre en local con Docker, desde una CLI fijada en el proyecto

| Campo | Valor |
|---|---|
| Estado | Reemplazado por [ADR-0024](0024-postgresql-18.md) |
| Fecha | 2026-12-07 |
| Sesión | S7 |

## Contexto
Las specs dejan para la S7 garantías que solo puede dar la base de datos: la unicidad ante operaciones simultáneas (R-12 de HU-01, R-14 de HU-02) y el aislamiento entre usuarios con RLS. Los repositorios en memoria no pueden probarlas.

## Decisión
Desarrollamos y probamos contra un Supabase local, en contenedores de Docker. La CLI es la dependencia de desarrollo `supabase` y se ejecuta con `npx supabase`; su configuración está en `supabase/config.jsonc`.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Un proyecto de Supabase en la nube | Los tests dependerían de la red y de una base compartida. Se retoma para el despliegue (S14) |
| Solo Postgres, sin Supabase | No trae `auth.uid()` ni los roles de Supabase: las políticas RLS no se probarían como en producción |
| CLI instalada de forma global | Cada equipo tendría su versión |

## Consecuencias
- La base se reconstruye desde las migraciones con `supabase db reset`, sin riesgo para datos reales.
- Cada equipo necesita Docker y memoria para los contenedores.
- Pertenecer al grupo `docker` equivale a tener permisos de administrador en la máquina.

## Cómo se verifica
`.github/workflows/database.yml` arranca Supabase con la CLI del proyecto en cada PR.
