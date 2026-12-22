# ADR-0001 · Vitest como runner, con umbrales de cobertura como piso

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0028](0028-pruebas-en-workerd.md) |
| Fecha | 2026-11-24 |
| Sesión | S4 |

## Contexto
En la S3 la suite usaba `node:test`, que corre TypeScript sin compilar y no necesita dependencias. Para la S4 hacían falta tres cosas que `node:test` no da bien:
- **Cobertura por sentencia con umbrales que fallen la ejecución.** La cobertura de `node:test` es experimental y reportaba 100 % de líneas en `authorization.ts`, cuando dos sentencias nunca corrían (el `return false` del chequeo de rol).
- **Un runner que Stryker entienda test a test** (ADR-0002). Con el runner `command`, Stryker contaba la suite entera como un solo test.
- **La herramienta que fija el stack del proyecto** para los tests desde la S4.

## Decisión
- Usamos **Vitest** con `@vitest/coverage-v8`.
- Seguimos con `node:assert/strict` en lugar de `expect`, para que la migración fuera de una línea y el diff probara que no cambió el comportamiento.
- `npm run check` corre `tsc` y la suite con cobertura. Los umbrales (`vitest.config.ts`) están en el nivel actual: 100 % de líneas y funciones, 99 % de sentencias, 97 % de ramas.
- `allowOnly: false`: un `.only` falla la ejecución en lugar de saltarse el resto.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Seguir con `node:test` | Sin umbrales fiables ni runner para Stryker |
| Jest | Necesita más configuración para transformar TypeScript en ESM, y el stack ya fija Vitest |
| Umbral de cobertura del 80 % | Con un 100 % de líneas, la suite tenía 56 mutantes vivos (ADR-0002). Un umbral bajo no protege nada |

## Consecuencias
- Un cambio que deje código sin ejecutar rompe `npm run check`, y por tanto el commit (ADR-0004).
- La cobertura es un **piso**, no una prueba de calidad: un test sin aserciones la sube igual. Eso lo mide ADR-0002.
- Una dependencia más (`vitest`), que hay que actualizar.
- Los umbrales se suben a mano cuando mejora la cobertura; nunca se bajan sin otro ADR.

## Cómo se verifica
`npm run check` falla si baja cualquier umbral o si hay un `.only`. El hook `exigir-verde.sh` lo corre antes de cada commit.
