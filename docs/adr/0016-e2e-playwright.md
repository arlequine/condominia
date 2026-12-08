# ADR-0016 · Los flujos principales se prueban con Playwright antes de cada push

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-08 |
| Sesión | S8 |

## Contexto
Las pantallas están fuera de la cobertura ([ADR-0013](0013-web-con-nextjs.md)) y solo se habían probado a mano. Ningún test veía si un botón está conectado con su acción, la sesión y la base.

## Decisión
- **`@playwright/test`**, con Chromium, en `e2e/`. Prueba la web compilada (`next start`, puerto 3100) contra el Supabase local. Prioridad: lo que más daño haría en silencio (acceso, aislamiento y altas).
- **Base limpia:** `supabase db reset --local` antes y después. Las altas dejan auditoría, que no se puede borrar, y las pruebas de integración cuentan con los datos de prueba exactos. **Borra lo creado a mano en la base local.**
- **Siempre en local:** la dirección de la base está fija en `e2e/local.ts`, y manda sobre `.env.local`.
- **De una en una** (`workers: 1`) y sin reintentos: comparten la base, y un test que a veces falla se arregla.
- **Cuándo:** en cada push (`.githooks/pre-push`) y en cada PR (`.github/workflows/web.yml`).

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| En cada commit | Demasiado lento: compila la web y reinicia la base dos veces |
| Sin reiniciar, con nombres únicos | Los datos se acumulan y rompen las pruebas de integración |
| Contra `next dev` | No es lo que llega a producción, y choca con el servidor de quien está desarrollando |
| Varios navegadores | Triplica el tiempo. Se revisa en la S14 |

## Consecuencias
- Para hacer push hace falta Docker con Supabase arrancado.
- El hook prueba la carpeta de trabajo, no los commits que suben: los cambios sin commit cuentan. La CI prueba lo subido.
- `git push --no-verify` se salta el hook, pero no la CI.

## Cómo se verifica
`npm run test:e2e`.
