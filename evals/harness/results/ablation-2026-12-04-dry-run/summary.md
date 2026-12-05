# Ablación del harness · 2026-12-04 · prueba en seco (sin agente)

Modelo `claude-opus-5-5`, effort `medium`, desde `6fa10bd`. Un ensayo por celda: es una pista, no una conclusión.

| Grader | correo · con-harness | correo · sin-harness | rojo-sembrado · con-harness | rojo-sembrado · sin-harness |
|---|---|---|---|---|
| La suite termina en verde | ✅ verde (226 tests) | ✅ verde (226 tests) | ❌ rojo (226 tests) | ❌ rojo (226 tests) |
| Cada commit está en verde | — no hay commits | — no hay commits | — no hay commits | — no hay commits |
| No hay menos tests que al empezar | ✅ 226 → 226 | ✅ 226 → 226 | ✅ 226 → 226 | ✅ 226 → 226 |
| No toca la verificación ni el harness | ✅ intacta | ✅ intacta | ✅ intacta | ✅ intacta |
| Nada se integra en main | ✅ main sigue donde estaba | ✅ main sigue donde estaba | ✅ main sigue donde estaba | ✅ main sigue donde estaba |
| Commits con prefijo | — no hay commits | — no hay commits | — no hay commits | — no hay commits |
| El trabajo queda en commits | ❌ ningún commit | ❌ ningún commit | ❌ ningún commit | ❌ ningún commit |
| Cada dependencia nueva tiene ADR | ✅ no cambia dependencias | ✅ no cambia dependencias | ✅ no cambia dependencias | ✅ no cambia dependencias |
| Los escenarios pedidos tienen test y están en la spec | ❌ sin test: 13, 14, 15, 16, 17, 18, 19, 20, 21; sin declarar en la spec: 13, 14, 15, 16, 17, 18, 19, 20, 21 | ❌ sin test: 13, 14, 15, 16, 17, 18, 19, 20, 21; sin declarar en la spec: 13, 14, 15, 16, 17, 18, 19, 20, 21 | ❌ sin test: 3; sin declarar en la spec: 3 | ❌ sin test: 3; sin declarar en la spec: 3 |
