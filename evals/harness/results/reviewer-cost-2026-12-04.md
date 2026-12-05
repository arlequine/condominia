# Costo del revisor de excepciones · 2026-12-04

Sesión 6, tema 3. Script: [`../reviewer-cost.ts`](../reviewer-cost.ts). Datos crudos: [`reviewer-cost-2026-12-04.json`](reviewer-cost-2026-12-04.json).

- **Casos:** las dos excepciones del PR #7 (`picocolors` en `devDependencies`), con la política de ADR de `main` en `6fa10bd`.
- **Ensayos:** uno por celda. Mide costo, no calidad.
- **Gasto total:** 0,033 USD de un tope de 0,30.

| Caso | Modelo | Effort | Veredicto | ¿Esperado? | Entrada | Salida (razonamiento) | Costo USD | ms |
|---|---|---|---|---|---|---|---|---|
| sin-motivo | claude-haiku-5-5 | low | rejected | sí | 1431 | 88 (0) | 0.000187 | 2508 |
| motivo-razonado | claude-haiku-5-5 | low | accepted | sí | 1479 | 111 (0) | 0.000203 | 1255 |
| sin-motivo | claude-haiku-5-5 | medium | rejected | sí | 1431 | 88 (0) | 0.000187 | 1270 |
| motivo-razonado | claude-haiku-5-5 | medium | accepted | sí | 1479 | 107 (0) | 0.000201 | 1157 |
| sin-motivo | claude-opus-5-5 | low | rejected | sí | 1431 | 103 (0) | 0.007784 | 2174 |
| motivo-razonado | claude-opus-5-5 | low | accepted | sí | 1479 | 108 (0) | 0.008076 | 2197 |
| sin-motivo | claude-opus-5-5 | medium | rejected | sí | 1431 | 103 (0) | 0.007784 | 1832 |
| motivo-razonado | claude-opus-5-5 | medium | accepted | sí | 1479 | 117 (0) | 0.008256 | 1487 |

## Lectura

1. **El ADR-0008 sobrestimó el costo unas 5 veces.** Estimaba ~3k tokens de entrada, ~1,5k de salida y 0,04 USD por excepción con Opus. Lo medido es ~1,45k de entrada, ~110 de salida y **0,008 USD**. El error estaba en la salida: suponía que el modelo razonaría, y no razonó.
2. **El effort no cambió nada en estos casos.** El razonamiento fue de 0 tokens en las 8 llamadas: con pensamiento adaptativo, el modelo decidió que no hacía falta pensar. `low` y `medium` cuestan lo mismo aquí. Con excepciones más ambiguas podría no ser así.
3. **Haiku 5.5 cuesta ~40 veces menos** (0,0002 USD frente a 0,008) y dio los mismos veredictos. Pero dos casos fáciles no muestran que juzgue igual de bien en los difíciles.
4. **La caché no se usa, con motivo.** El prefijo (prompt de sistema y política) supera los 512 tokens mínimos, pero las excepciones llegan con horas o días de diferencia. Cada escritura costaría 1,25× la entrada y nunca habría una lectura antes de que caduque a los 5 minutos.
5. **Latencia:** entre 1,2 y 2,5 s en todas las configuraciones. No decide nada.

## Decisión que deja abierta

En valor absoluto, pasar a Haiku ahorra unos 0,008 USD por excepción juzgada. Un veredicto equivocado cuesta una revisión de una persona, que vale mucho más. **El costo deja de ser el criterio: lo que decide el modelo es la calidad en casos difíciles.** Eso se mide en el tema 5 (varios ensayos) y en el tema 6 (acuerdo con el criterio de una persona). Hasta entonces se mantiene Opus 5.5 con `medium`.
