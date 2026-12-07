# Lectura de la calibración · 2026-12-07

Sesión 6, tema 6. Datos: [`summary.md`](summary.md) y [`results.json`](results.json).

- **Acuerdo: 7 de 12 (58 %), kappa 0,21.** Es el mismo acuerdo que un juez que siempre acepta. Con 12 casos, la estimación es muy imprecisa.
- **Estable en los 12 casos (3 de 3 ensayos).** La estabilidad no es acierto: repite igual sus desacuerdos.
- **1 falsa aceptación (caso 5) y 4 falsos rechazos (3, 6, 8, 11)** respecto a las etiquetas de la persona.
- **El caso 9 es un acuerdo equivocado sobre los hechos:** persona y juez aceptan que `fast-xml-parser` ya no se usa, pero `tools/site-inspector` lo importa. El acuerdo no mide la verdad, y ni la persona ni el juez tenían acceso al repo.

## Decisión

El juez **sigue sin bloquear** (ADR-0008). No se cambian el prompt ni las etiquetas a partir de esta tabla: ajustarlos a estos 12 casos y volver a medir con ellos daría un acuerdo alto y falso.

## Arbitraje (2026-12-07)

El estudiante releyó los cinco desacuerdos contra la política y cambió las cinco etiquetas: 3, 6, 8 y 11 a rechazada, y 5 a aceptada.

**El acuerdo publicado sigue siendo 7 de 12.** Con las etiquetas nuevas sería 12 de 12, pero no es una medida válida: se cambiaron después de ver las razones del juez y la lectura del mentor, y todas hacia el lado del juez (anclaje). Estos 12 casos pasan a ser de desarrollo.

## Pendiente

Medir con casos nuevos, etiquetados a ciegas.
