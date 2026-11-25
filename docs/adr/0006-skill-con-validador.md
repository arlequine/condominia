# ADR-0006 · Una skill que produce hallazgos entrega un reporte que valida un script, y un hook lo hace obligatorio

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-11-25 |
| Sesión | S5 |

## Contexto
`revisar-spec` (S3) es 100 % prompt. Sus reglas ("no apruebes un criterio sin evidencia citada", "solo A o B pasan a implementación") no las comprueba nadie: la salida es Markdown libre en el chat. Es el mismo problema del ADR-0004: una regla escrita es una sugerencia.

La Skill de Tech Lead (`auditar-sitio`) produce hallazgos de accesibilidad y SEO técnico sobre un sitio. Si su salida fuera texto libre, la nota, el orden o una evidencia inventada dependerían del modelo en cada ejecución.

## Decisión
Separamos hechos, juicio y verificación:

| Pieza | Quién | Qué |
|---|---|---|
| Hechos | `site-inspector` (ADR-0005) | Datos estructurados del sitio, sin el contenido de los archivos |
| Catálogo | `.claude/skills/auditar-sitio/reglas.json` | 20 reglas: área, severidad, `fact` o `judgment`, tool, alcance y trigger. Lo que se puede decidir una vez (umbrales, severidades) se decide aquí, no en cada auditoría |
| Juicio | El modelo, con `SKILL.md` | Aplica las reglas, juzga las de `judgment`, redacta las recomendaciones y declara `limitations` |
| Verificación | `tools/tech-lead-report` | Esquema, orden por severidad, ids únicos, regla del catálogo y su área, evidencia que cite archivos publicados y **nota calculada a partir de los hallazgos**. Todos los errores a la vez |
| Obligatoriedad | `.claude/hooks/validar-reporte.sh` | `PostToolUse` sobre `docs/calidad/tech-lead/*.json` devuelve los errores al agente; `Stop` no le deja terminar con un reporte inválido |

- El reporte es un archivo, `docs/calidad/tech-lead/<sitio>.json`, versionado como evidencia. Un mensaje en el chat no pasa por ninguna tool y ningún hook lo vería.
- La nota es una función: D sin inspección o con 3 o más blockers; C con 1 o 2; B sin blockers y con algún major; A sin ninguno de los dos.
- El validador distingue con su código de salida a quién le toca: 1, el agente corrige el reporte; 2, una persona corrige el harness.
- La misma validación la llaman la skill (para corregir rápido) y el hook (como garantía): un solo validador, dos llamadores.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Solo una instrucción en `SKILL.md` ("valida antes de entregar") | No es determinista: es la regla escrita del ADR-0004 |
| Reporte en el chat, en Markdown | No hay nada que interceptar ni contra qué validar |
| Solo `PreToolUse` sobre `Write` | Con `Edit` solo llega un fragmento; habría que simular la edición para validar el resultado |
| Que el modelo elija la nota | Dos ejecuciones con los mismos hallazgos podrían dar notas distintas |
| Reportes en `reports/` | Está en `.gitignore`: la evidencia no quedaría versionada |

## Consecuencias
- Un reporte que llega al repo cumple todo lo que un script puede comprobar. En la primera auditoría real (`arlequin-dev`, nota C, 13 hallazgos), la salida coincidió hallazgo por hallazgo con la predicción hecha a partir de los hechos.
- El validador **no ve el juicio**. En esa misma auditoría, TL-013 recomienda `font-display: swap` cuando la URL ya lo trae, y nada comprueba que los valores del `detail` sean los que devolvió la tool. Eso queda para la revisión humana y para un juez calibrado (S6).
- La severidad de un hallazgo es la de su regla, pero el validador no lo comprueba: un modelo podría rebajar una severidad para mejorar la nota. Que el validador la compare con el catálogo queda *sugerido*.
- `Stop` deja terminar si `stop_hook_active` es true, para no entrar en un bucle infinito: tras un segundo intento fallido, un reporte puede quedar inválido.
- Un reporte escrito con Bash se salta el `PostToolUse`, pero no el `Stop`, que revisa la carpeta entera.
- Un cambio en el sitio puede invalidar un reporte viejo, porque la evidencia debe existir en el `dist/` actual. Es intencional: el reporte describe el sitio de hoy.

## Cómo se verifica
- `validate.test.ts`, `run.test.ts` y `main.test.ts`, con mutación al 100 % en el validador y al 99 % en el CLI.
- `catalog.test.ts` falla si el catálogo pierde su forma, repite un id, usa un prefijo que no corresponde a su área o asigna una regla de página a una tool de sitio.
- `bash .claude/hooks/test-validar-reporte.sh` (9 casos) falla si el hook deja de bloquear un reporte inválido o empieza a bloquear uno válido.
