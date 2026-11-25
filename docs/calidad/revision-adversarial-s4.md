# Revisión adversarial de `sesion-04-tdd`

| Campo | Valor |
|---|---|
| Fecha | 2026-11-24 |
| Revisor | Subagente `pr-review` (`.claude/agents/pr-review.md`), solo lectura, sobre `main...sesion-04-tdd` |
| Arbitraje | El estudiante y el agente principal, hallazgo por hallazgo |
| Resultado | 14 hallazgos: 10 reales y corregidos, 2 pospuestos, 1 fuera de alcance, 1 falso positivo |

## Cómo se hizo

**El encargo.** El revisor tenía que demostrar que la rama estaba mal, en seis frentes por prioridad: código contra spec, tests que no comprueban lo que dicen, formas de rodear los hooks, huecos de `specs.test.ts`, seguridad de HU-02 y afirmaciones falsas en los ADRs. No recibió las conclusiones del agente principal (qué mutantes eran equivalentes, qué límites estaban aceptados), para que no se anclara a ellas. Se le pidió verificar cada hallazgo con un comando o una cita, intentar refutarlo antes de reportarlo y marcar si ya estaba documentado como límite.

**Lo que ejecutó.** Sobre un `git archive` de la rama, fuera del repo: `npm run check`, `stryker run`, los scripts de prueba de los hooks y repos temporales para probar cada forma de rodearlos.

**El arbitraje.** Cada hallazgo pasó tres preguntas:
1. ¿Se reproduce? La evidencia es un comando o una cita, no una impresión.
2. ¿Contradice algo escrito (spec, ADR, `CLAUDE.md`)? Si no, es una opinión de diseño.
3. ¿Ya estaba aceptado como límite? Entonces es un falso positivo o, como mucho, un pedido de documentarlo mejor.

F1, F4 y F8 se reprodujeron de forma independiente antes de decidir.

## Hallazgos y veredicto

| ID | Severidad | Hallazgo | Veredicto | Resolución | Commit |
|---|---|---|---|---|---|
| F4 | Importante | `inviteResident` ignoraba el conflicto de `create` y **enviaba el código a un correo que ya tenía cuenta**, devolviendo `ok`. Además guardaba el correo sin normalizar | **Real.** Contradice §5.5 pasos 6 y 7 de HU-02 | Escenarios 4, 5 y 38 con TDD (rojo por aserción, verde mínimo). Al reintroducir el defecto, el escenario 38 falla | `892d259` |
| F1 | Importante | `exigir-verde.sh` no detectaba `command git commit`, `git add . & git commit`, `git "commit"`, `(git commit)`, `bash -c "…"` y otras formas | **Real.** La cabecera solo declaraba `eval`, scripts y alias | El hook busca `git` y luego `commit` en cualquier segmento, tras quitar comillas y cortar por `; & \| ( ) { }`. Acepta el falso positivo `echo git commit`. 10 casos nuevos | `eca3708` |
| F2 | Importante | La regex de tests apagados no veía `.skipIf`, `.runIf`, `.fails`, `test.skip.each` ni `ctx.skip()` | **Real.** Una lista negra siempre tiene huecos | Además de ampliar la regex, el hook lee el resumen de Vitest y bloquea si hay tests `skipped` o `todo` | `eca3708` |
| F3 | Importante | ADR-0004 afirmaba que "un commit en rojo es imposible" | **Real.** Falso por F1 y F2, y porque el agente puede editar los propios hooks | Redacción corregida y límites declarados. Proteger `.claude/` con reglas de permisos queda *sugerido* para S6 | `eaa834d` |
| F5 | Importante | Ningún test comprobaba `UnitProblem.reason` (contrato de §5.4 de HU-01), y la clasificación de mutantes que promete ADR-0002 no estaba en el repo | **Real** | 8 aserciones de `reason` en 7 escenarios (mueren los 7 mutantes) y [`mutantes-s4.md`](mutantes-s4.md) | `89bd02b` |
| F6 | Menor | `specs.test.ts` contaba un test comentado como existente | **Real.** Tapaba un escenario faltante | Solo cuenta `test("Escenario…` al inicio de línea | `3ce06a5` |
| F7 | Menor | "Escenarios implementados" admitía números inexistentes | **Real** | Nueva aserción: cada número declarado existe en la spec | `3ce06a5` |
| F8 | Menor | El pathspec `src/**/*.test.ts` no veía `src/x.test.ts` | **Real.** Reproducido | `:(glob)` en los pathspecs y un caso nuevo en `test-hooks-tdd.sh` | `eca3708` |
| F9 | Menor | Los hooks de Edit/Write no ven cambios hechos con Bash | **Real**, inherente al matcher por herramienta | Declarado en las cabeceras y en ADR-0004 | `eca3708` |
| F12 | Menor | ADR-0002 decía 93.4 %; con HU-02 el total era 92.28 % | **Real.** El 93.4 % era de HU-01 sola | Las dos cifras con su contexto; el total final es 93.19 % | `eaa834d` |
| F13 | Menor | R-05 no fijaba la unidad de los 254 caracteres; la spec no fijaba entropía, huella ni comparación en tiempo constante | **Real** | Spec HU-02 v0.1.1: code points en R-05 a, y P-09 (S13) | `eaa834d` |
| F11 | Menor | El contrato del catálogo compara la auditoría contra una base relativa; rama muerta en `in-memory-catalog.ts:59` | **Pospuesto.** No produce un comportamiento incorrecto, y el doble se reemplaza en S7 | Anotado en `mutantes-s4.md` | — |
| F14 | Menor | El escenario 1 usa un correo ya normalizado y no revisa la respuesta | **Fuera de alcance.** La spec limita la verificación del escenario 1; lo cubren los escenarios 5 (ya implementado) y 25 | — | — |
| F10 | Menor | Quitar el chequeo de rol de `canManage*` deja la defensa en el caso de uso | **Falso positivo.** Decisión explícita, documentada en `authorization.ts` y en `docs/arquitectura.md`. El revisor ya lo marcaba como documentado | Descartado | — |

## Lo que se aprende

- **La revisión midió, no opinó.** 13 de 14 hallazgos resistieron el arbitraje porque cada uno traía un comando o una cita.
- **Pedir que intente refutar filtra el ruido.** El único falso positivo llegó marcado como "documentado".
- **Los defectos importantes estaban en lo hecho con prisa:** los hooks y el primer escenario de HU-02, no el trabajo del tema 1.
- **F2 cambió el diseño, no solo la regex:** preguntar al runner cuántos tests saltó es determinista; una lista de patrones, no.
- **Una revisión hecha por el mismo agente que escribió el código es más débil.** Esta, con un revisor sin contexto y con herramientas para reproducir, encontró F4, que el ciclo TDD no había atrapado porque ningún escenario implementado lo pedía.
