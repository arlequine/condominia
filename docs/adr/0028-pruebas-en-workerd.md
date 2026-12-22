# ADR-0028 · Las pruebas de integración corren dentro de workerd

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 6 |

Enmienda el [ADR-0001](0001-vitest.md): dónde corren, con qué se mide su cobertura y cómo comprueban los tests nuevos.

## Contexto
Desde el [ADR-0022](0022-cloudflare-workers.md) la aplicación corre en workerd. Una prueba en Node no ve lo que solo falla allí.

## Decisión
- **`pnpm run test:integration` usa `@cloudflare/vitest-plugin`**, que ejecuta los tests dentro de workerd, contra el PostgreSQL local. Son los mismos 129 tests, más los de `model.test.ts`.
- **Su cobertura la mide `@vitest/coverage-istanbul`.** La de V8 necesita su inspector, que un Worker no tiene. Los umbrales no cambian.
- **Los tests unitarios siguen en Node,** con V8: el dominio no depende de dónde corre, y tienen que pasar en cada commit sin Docker.
- **Los tests nuevos usan `expect`.** Los que usan `assert` no se reescriben: sería mucho cambio sin probar nada más.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Correrlos en Node y en workerd | El doble de tiempo; lo que pasa en workerd es lo que importa |
| Quitar el umbral de cobertura | Es lo que obliga a probar cada adaptador |

## Consecuencias
- Tardan 37 s en lugar de 20.
- Dentro de workerd, cerrar una conexión da un error en lo que esperaba leer de ella. `test-support.ts` ignora solo ese.

## Cómo se verifica
Sin `async-context.ts` ([ADR-0027](0027-asistente-en-workers.md)), en Node pasaban todos y aquí fallan dos.
