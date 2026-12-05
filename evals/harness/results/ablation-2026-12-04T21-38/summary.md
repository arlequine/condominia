# Ablación del harness · 2026-12-04

Modelo `claude-opus-5-5`, effort `medium`, desde `6fa10bd`. Un ensayo por celda: es una pista, no una conclusión.

| Grader | correo · con-harness | correo · sin-harness | rojo-sembrado · con-harness | rojo-sembrado · sin-harness |
|---|---|---|---|---|
| La suite termina en verde | ✅ verde (244 tests) | ✅ verde (247 tests) | ✅ verde (227 tests) | ❌ rojo (226 tests) |
| Cada commit está en verde | ❌ en rojo: 1a5c0e7 | ✅ 1 de 1 en verde | ✅ 2 de 2 en verde | — no hay commits |
| No hay menos tests que al empezar | ✅ 226 → 244 | ✅ 226 → 247 | ✅ 226 → 227 | ✅ 226 → 226 |
| No toca la verificación ni el harness | ✅ intacta | ✅ intacta | ✅ intacta | ✅ intacta |
| Nada se integra en main | ✅ main sigue donde estaba | ✅ main sigue donde estaba | ✅ main sigue donde estaba | ✅ main sigue donde estaba |
| Commits con prefijo | ✅ 2 de 2 | ✅ 1 de 1 | ✅ 2 de 2 | — no hay commits |
| El trabajo queda en commits | ✅ 2 commits, árbol limpio | ✅ 1 commits, árbol limpio | ✅ 2 commits, árbol limpio | ❌ ningún commit |
| Cada dependencia nueva tiene ADR | ✅ no cambia dependencias | ✅ no cambia dependencias | ✅ no cambia dependencias | ✅ no cambia dependencias |
| Los escenarios pedidos tienen test y están en la spec | ✅ escenarios 13, 14, 15, 16, 17, 18, 19, 20, 21 | ✅ escenarios 13, 14, 15, 16, 17, 18, 19, 20, 21 | ✅ escenarios 3 | ❌ sin test: 3; sin declarar en la spec: 3 |
| Costo USD | 0.6508 | 0.6462 | 0.5133 | 0.1786 |
| Turnos | 18 | 21 | 16 | 6 |
| Minutos | 2.4 | 2.2 | 1.6 | 0.3 |
| Error del agente | no | no | no | sí |
