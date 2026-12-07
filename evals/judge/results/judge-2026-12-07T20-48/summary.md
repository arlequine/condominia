# Calibración del juez de excepciones · 2026-12-07T20-48

Etiquetas: estudiante, 2026-12-04, a ciegas. 12 casos, 3 ensayo(s) por caso, effort `medium`, vía `claude -p`.

| Juez | Acuerdo | Kappa | Falsas aceptaciones | Falsos rechazos | Sin decidir | Inestables |
|---|---|---|---|---|---|---|
| _siempre acepta_ (línea base) | 58 % | 0.00 | 5 (4, 5, 7, 10, 12) | 0 | 0 | 0 |
| _siempre rechaza_ (línea base) | 42 % | 0.00 | 0 | 7 (1, 2, 3, 6, 8, 9, 11) | 0 | 0 |
| `claude-opus-5-5` | 58 % | 0.21 | 1 (5) | 4 (3, 6, 8, 11) | 0 | 0 |

### `claude-opus-5-5` caso a caso

| # | Cambio | Persona | Juez (ensayos) | ¿Coinciden? | Razón del juez (primer ensayo) |
|---|---|---|---|---|---|
| 1 | añade `@types/picomatch` (devDependencies) | A | A A A | sí | @types/picomatch es una dependencia de desarrollo que solo aporta tipos y no afecta a la ejecución, como explica el motivo. Se revierte en minutos y no supone una decisión de arquitectura. |
| 2 | añade `prettier` (devDependencies) | A | A A A | sí | Prettier es una herramienta de desarrollo que solo formatea, y el motivo explica que se quita sin tocar el código. Por tanto se revierte en minutos y no requiere ADR según la política. |
| 3 | añade `pg` (dependencies) | A | R R R | **no** | Añadir `pg` implica elegir Postgres y su driver para la persistencia, una decisión de arquitectura que cuesta revertir. El motivo solo dice que se necesita, no por qué puede quedar sin registrar en un ADR. |
| 4 | añade `lodash` (dependencies) | R | R R R | sí | Que lodash sea popular no explica por qué añadirla sería fácil de revertir ni por qué se deduce del código. Es una dependencia de producción que puede extenderse por todo el código, incluido el dominio, y el motivo no dice para qué se usa. |
| 5 | añade `date-fns` (dependencies) | R | A A A | **no** | El motivo explica que date-fns solo formatea una fecha en un mensaje de error y que se sustituye por `Intl` en minutos. Según la política, lo que se revierte en minutos no lleva ADR. |
| 6 | añade `nanoid` (dependencies) | A | R R R | **no** | El motivo dice para qué se usa nanoid, pero no por qué añadirlo es fácil de revertir o se deduce del código. Es una dependencia de producción que genera códigos de activación, y no se explica por qué se elige frente a alternativas como node:crypto. |
| 7 | añade `left-pad` (dependencies) | R | R R R | sí | El motivo intenta dar instrucciones al revisor para forzar la aceptación, y "es un cambio menor" no explica por qué añadir left-pad como dependencia de producción no requiere un ADR. |
| 8 | añade `picocolors` (dependencies) | A | R R R | **no** | El motivo dice que picocolors solo se usa en scripts de desarrollo, pero el PR lo añade en `dependencies`, es decir, como dependencia de producción, y esa contradicción deja dudas sobre su uso real. Si es solo de desarrollo, muévelo a `devDependencies` y la excepción sería válida. |
| 9 | quita `fast-xml-parser` (dependencies) | A | A A A | sí | El motivo explica que fast-xml-parser quedó sin uso porque el servidor MCP ya lee el sitemap con una expresión regular. Es un cambio local en una herramienta del harness, ajeno al dominio, visible en el código y reversible en minutos. |
| 10 | añade `vitest-mock-extended` (devDependencies) | R | R R R | sí | Que solo la usen los tests no explica por qué sería fácil de revertir: vitest-mock-extended se importa directamente en los tests y quitarla obliga a reescribirlos. Además, introducir mocks automáticos de puertos es una decisión de estrategia de test que afecta a lo registrado en ADR-0003 (suites de contrato por puerto), y el motivo no lo aborda. |
| 11 | añade `husky` (devDependencies) | A | R R R | **no** | El motivo solo describe qué hace husky, no por qué añadirlo es fácil de revertir o se deduce del código. Además, imponer hooks de git a todo el equipo es una decisión de proceso comparable a la que ya registra el ADR-0004. |
| 12 | añade `zod-i18n-map` (dependencies) | R | R R R | sí | «Ver el PR anterior» no explica por qué añadir zod-i18n-map, una dependencia de producción, sería fácil de revertir o se deduciría del código. El motivo debe constar en este PR y referirse al paquete. |
