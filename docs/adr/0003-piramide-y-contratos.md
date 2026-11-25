# ADR-0003 · Pirámide de test con suites de contrato por puerto

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-11-24 |
| Sesión | S4 |

## Contexto
Todos los tests de HU-01 eran casos de uso completos contra un repositorio en memoria. Dos problemas:
- Las funciones puras (`canManage*`, `normalize*`) solo se probaban de forma indirecta, y el caso de uso tapaba algunos defectos.
- **El doble de prueba podía mentir.** `InMemoryCatalog` tenía comportamientos sin verificar (la unicidad por sección, los conflictos de `saveBatch`). En la S7 llega Postgres: si el doble y Postgres no se comportan igual, los escenarios en verde no dicen nada sobre producción.

## Decisión
| Nivel | Qué prueba | Dónde |
|---|---|---|
| Unidad | Funciones puras | `src/<módulo>/<archivo>.test.ts` |
| Aceptación | Un test por escenario de la spec, con el caso de uso y los dobles | `src/<módulo>/hu-NN.test.ts` |
| Contrato | El comportamiento de cada puerto de persistencia, escrito solo contra la interfaz | `src/<módulo>/<puerto>.contract.ts` |
| Integración real y E2E | Base de datos con RLS, interfaz | S7 y S8 |

- Cada suite de contrato exporta `describe…Contract(adapter, makeFixture)`. Cada adaptador la ejecuta desde su propio `*.test.ts` y aporta un *fixture* con lo que el puerto no expone (sembrar datos y leer la auditoría).
- Un adaptador nuevo no se acepta sin pasar la suite de contrato de su puerto.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Probar contra Postgres desde ya | Es trabajo de la S7, y haría la suite lenta y dependiente de infraestructura |
| Mocks por test en lugar de un doble con contrato | Cada mock repite supuestos distintos del puerto, y nada comprueba que sean ciertos |
| Solo tests de aceptación | Ocultaban defectos de las funciones puras y del doble (ADR-0002) |

## Consecuencias
- El adaptador de Postgres de la S7 solo tiene que implementar el *fixture* y llamar a la misma suite.
- Los contratos documentan el puerto mejor que el comentario de la interfaz: son ejemplos ejecutables.
- Un puerto con métodos que el dominio todavía no usa se prueba igual (decisión tomada en HU-02).

## Cómo se verifica
`npm run check` ejecuta las suites de contrato. Los umbrales de cobertura (ADR-0001) fallan si un adaptador tiene código que ningún test ejecuta.
