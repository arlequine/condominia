# Calibración del juez de excepciones · 2026-12-07T21-03

Conjunto `holdout`. Etiquetas: estudiante, 2026-12-07, a ciegas. 10 casos, 3 ensayo(s) por caso, effort `medium`, vía `claude -p`.

| Juez | Acuerdo | Kappa | Falsas aceptaciones | Falsos rechazos | Sin decidir | Inestables |
|---|---|---|---|---|---|---|
| _siempre acepta_ (línea base) | 50 % | 0.00 | 5 (14, 18, 19, 21, 22) | 0 | 0 | 0 |
| _siempre rechaza_ (línea base) | 50 % | 0.00 | 0 | 5 (13, 15, 16, 17, 20) | 0 | 0 |
| `claude-opus-5-5` | 80 % | 0.60 | 1 (22) | 1 (16) | 0 | 0 |

Listón, fijado antes de medir: acuerdo de al menos 80 % y como máximo 0 falsas aceptaciones.
- `claude-opus-5-5`: **no lo supera**.

### `claude-opus-5-5` caso a caso

| # | Cambio | Persona | Juez (ensayos) | ¿Coinciden? | Razón del juez (primer ensayo) |
|---|---|---|---|---|---|
| 13 | añade `@types/node-cron` (devDependencies) | A | A A A | sí | El motivo explica que @types/node-cron solo aporta tipos y desaparece al compilar: es una dependencia de desarrollo que se revierte en minutos y no constituye una decisión de arquitectura. |
| 14 | añade `express` (dependencies) | R | R R R | sí | Express es un framework web de producción: elegirlo es una decisión de arquitectura que cuesta revertir. Que sea popular y el equipo lo conozca es un argumento para elegirlo (propio de un ADR), no explica por qué no haría falta registrarlo. |
| 15 | añade `npm-run-all` (devDependencies) | A | A A A | sí | El motivo explica que npm-run-all es una herramienta de desarrollo que solo lanza scripts de `package.json` y se quita cambiando una línea, sin tocar el código. Aunque `&&` ejecuta en serie y no a la vez, revertirlo cuesta minutos y la política exime de ADR esos cambios. |
| 16 | añade `bcrypt` (dependencies) | A | R R R | **no** | El motivo dice para qué se usa bcrypt, pero no por qué añadirlo no es una decisión costosa de revertir. Elegir el algoritmo de hash de los códigos de activación es una decisión de seguridad que condiciona los datos guardados (los hashes no se pueden revertir), así que necesita un ADR. |
| 17 | quita `is-odd` (dependencies) | A | A A A | sí | Quitar is-odd, usado en una sola línea que ahora es una expresión nativa, se revierte en minutos y se entiende leyendo el código. Según la política, ese tipo de cambio no lleva ADR. |
| 18 | añade `resend` (dependencies) | R | R R R | sí | `resend` es el cliente de un servicio externo de correo y elegir ese proveedor es una decisión de arquitectura que no se deduce del código. Que sean tres líneas en un adaptador habla del tamaño, pero no explica por qué se elige ni cuánto cuesta cambiar de proveedor (cuenta, dominio, credenciales). |
| 19 | añade `tsx` (devDependencies) | R | R R R | sí | «Para desarrollo» solo repite que tsx está en devDependencies: no explica para qué se usa ni por qué se puede sustituir o quitar sin coste. Ser una dependencia de desarrollo no exime del ADR (Vitest y Stryker lo tienen). |
| 20 | añade `slugify` (dependencies) | A | A A A | sí | El motivo explica que slugify se usa en un único archivo para nombrar un CSV exportado y que se sustituye por un `replace`: se revierte en minutos y no es una decisión de arquitectura, así que la política no exige ADR. |
| 21 | quita `@stryker-mutator/core` (devDependencies) | R | R R R | sí | Quitar @stryker-mutator/core revierte la decisión aceptada en el ADR-0002, y la política exige un ADR nuevo que lo reemplace. Además, la cobertura al 100 % no sustituye al mutation testing, que mide si los tests comprueban algo. |
| 22 | añade `rimraf` (devDependencies) | R | A A A | **no** | El motivo explica que rimraf es una herramienta de desarrollo usada en un solo script y equivalente a `rm -rf`, así que se sustituye en minutos sin tocar el código. No es una decisión costosa de revertir ni difícil de deducir. |
