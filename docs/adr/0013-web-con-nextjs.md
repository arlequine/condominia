# ADR-0013 · La web es Next.js 16: lee y escribe desde el servidor, y Supabase solo identifica al usuario

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0023](0023-api-con-hono.md) |
| Fecha | 2026-12-07 |
| Sesión | S7 |

## Contexto
El temario pide Next.js 16 con App Router. El ADR-0012 no deja que el navegador toque las tablas, así que los datos tienen que pasar por un servidor que sepa quién los pide ([`specs/acceso.md`](../../specs/acceso.md)).

## Decisión
- **La web** usa `next`, `react` y `react-dom` (con `@types/react` y `@types/react-dom`), en `src/app/`. Las páginas son Server Components que leen Postgres; los formularios son Client Components que llaman a Server Actions, y estas, a los casos de uso.
- **La sesión** usa `@supabase/ssr` y `@supabase/supabase-js`, solo en el servidor y con una cookie `httpOnly`. `src/proxy.ts` la renueva, pero no autoriza: lo hace cada página y cada acción.
- **Un solo camino a la base:** las páginas solo pueden usar `transactAs(userId)` de `src/web/database.ts`, que siempre aplica RLS.
- **`server-only`** en los módulos con credenciales: si un Client Component los importa, la compilación falla.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Leer las tablas desde el navegador con `supabase-js` | Contradice el ADR-0012 |
| Una API REST propia entre la web y el dominio | Una capa más sin nadie más que la use |
| Una carpeta aparte para la web, con su propio `tsconfig.json` | Más configuración; `src/app/` es la convención de Next.js |

## Consecuencias
- El dominio no cambia: la web es otro adaptador.
- TypeScript resuelve los módulos como `bundler`, porque con `nodenext` no encuentra los de Next.js. Ya no avisa si a un script de `tools/` le falta la extensión en un import.
- `src/app/`, `src/web/` y `src/proxy.ts` quedan fuera de la cobertura y de Stryker: no tienen reglas de negocio y los probará Playwright (S8). **Hasta entonces, solo se han probado a mano.**

## Cómo se verifica
`npm run build` en cada PR (`.github/workflows/web.yml`). Las reglas de acceso, en `src/access/access.test.ts`.
