# ADR-0002 · Mutation testing con Stryker para medir si los tests comprueban algo

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-11-24 |
| Sesión | S4 |

## Contexto
Los 48 escenarios de HU-01 pasaban en verde con 100 % de cobertura de líneas. Stryker generó 391 mutantes y **56 sobrevivieron** (85.7 %). Entre ellos, una fuga de aislamiento entre residenciales: con la condición del ámbito residencial cambiada por `true`, ningún test fallaba, porque el mundo de prueba solo tenía una residencial. La cobertura no podía verlo: la línea se ejecutaba, pero nadie comprobaba su resultado.

## Decisión
- Usamos **Stryker** (`@stryker-mutator/core` 10 y `vitest-runner`) con `coverageAnalysis: "perTest"`. Se ejecuta con `npm run mutation`.
- Muta `src/**/*.ts` salvo tests, contratos, `types.ts` y `ports.ts`.
- **Umbral de corte: 85 %.** Por debajo, `npm run mutation` falla.
- Cada mutante vivo se clasifica: **hueco real** (falta un test), **equivalente** (no cambia el comportamiento observable desde ese nivel), **código muerto** (se corrige refactorizando) o **fuera de alcance** (dobles de prueba). La equivalencia depende del nivel desde el que se mira: la suite de contrato (ADR-0003) mató mutantes que eran equivalentes desde el caso de uso.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Solo cobertura | No distingue un test que ejecuta una línea de uno que comprueba su resultado |
| Revisar los tests a ojo | No escala y depende de quien revisa; Stryker da una lista concreta |
| Exigir 100 % de mutantes muertos | Los equivalentes no se pueden matar: obligaría a tests sin sentido |

## Consecuencias
- En HU-01 la puntuación pasó de 85.7 % a 93.4 % en esta sesión, con 35 tests nuevos. Con HU-02 a medio implementar, el total queda en 93.19 % al cierre. El detalle y la clasificación de cada mutante vivo están en [`docs/calidad/mutantes-s4.md`](../calidad/mutantes-s4.md).
- En una historia a medio implementar la puntuación baja **a propósito**: los mutantes vivos son la lista de los próximos escenarios.
- `npm run mutation` tarda unos 15 s: no va en `npm run check`, que corre en cada commit.
- Stryker no puede reescribir el `tsconfig` con TypeScript 7, así que corre sin comprobar tipos (`tsconfigFile` apunta a un archivo que no existe, a propósito). Algunos mutantes que `tsc` rechazaría cuentan como vivos.

## Cómo se verifica
`npm run mutation` falla por debajo del 85 %. Todavía no lo ejecuta nada automáticamente: entra en CI en la S6.
