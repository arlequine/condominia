# Cuándo no usar Spec Driven Development

| Campo | Valor |
|---|---|
| Versión | 0.1 |
| Fecha | 2026-11-23 |
| Origen | Sesión 3, tema 5. Se basa en lo que costó y lo que aportó la spec de HU-01 (v0.1 a v0.3) |
| Se aplica junto con | [`CLAUDE.md`](../../CLAUDE.md), sección "Spec Driven Development" |

## 1. El principio

Una spec vale la pena cuando **adivinar sale más caro que escribirla**. Adivinar sale caro cuando hay reglas de negocio con más de una lectura posible, cuando un error afecta la seguridad o los datos de otra privada, o cuando el resultado es difícil de deshacer.

Si un cambio no tiene ninguna de esas tres cosas, la spec es papeleo: añade una versión, una revisión y un historial que nadie va a leer, y el contrato real ya existe en otro sitio (los tests, el tipo o la herramienta que valida).

## 2. Lo que enseñó HU-01

| | Evidencia |
|---|---|
| **Lo que aportó** | Las preguntas difíciles salieron **antes** del código o justo al escribirlo: ceros a la izquierda (P-01), `"0 14"` (P-09), caracteres invisibles que Unicode clasifica como letras, longitud tras pasar a mayúsculas (`"ß"` → `"SS"`). `revisar-spec` encontró una contradicción entre R-09 y el escenario 16 que ningún test habría marcado. Cada decisión quedó escrita con su porqué. |
| **Lo que costó** | Tres versiones de la spec, dos revisiones y 48 escenarios para dos casos de uso. Mantener la spec en sincronía con el código fue más trabajo que el código. El valor estuvo en las reglas de texto y de permisos, no en las partes mecánicas. |
| **Conclusión** | SDD rinde donde hay **reglas** (normalización, unicidad, autorización, aislamiento). Donde solo hay **mecánica**, el mismo rigor se obtiene más barato con un test. |

## 3. No uses SDD en estos casos

| Caso | Por qué no | Qué hacer en su lugar |
|---|---|---|
| **Refactor sin cambio de comportamiento**: renombrar, mover, extraer funciones, formato, actualizar dependencias | Los escenarios no cambian, así que los tests ya son el contrato | Cambio con `pnpm run check` en verde antes y después. Commit `chore:` que diga qué se reorganizó |
| **Bug que una spec ya cubre**: el código no cumple un escenario que ya existe | La spec ya dice qué es correcto; no hay nada que decidir | Arreglar el código con `fix:` y, si el escenario no tenía test fiel, corregir el test. La spec no sube de versión |
| **Exploración o spike**: probar Supabase, un prototipo de interfaz, medir un enfoque | Todavía no se sabe qué se quiere; una spec escrita ahora fija una idea sin probar | Rama desechable (`spike-<tema>`), sin fusionar. Las conclusiones se apuntan como pregunta `P-NN` en la spec o el PRD que corresponda. Si el spike se queda, **entonces** se escribe la spec |
| **Comportamiento que se juzga por calidad, no por reglas exactas**: el tono del asistente, cómo resume, cómo interpreta un mensaje ambiguo (S10–S12) | Un "Entonces" con texto literal no puede verificar una respuesta generada | Evals con casos y una rúbrica. Lo que **sí** lleva spec son las herramientas que el asistente invoca (crear un pase, por ejemplo), porque ahí hay reglas exactas |
| **Configuración e infraestructura**: CI, hooks, harness, scripts, `tsconfig` | El contrato es que la herramienta corra; quien la valida es la propia herramienta | Probarlo ejecutándolo. Explicar el porqué en el commit o en el `README` |
| **Documentación**: README, lecciones, la bitácora | No hay comportamiento que verificar | Revisión normal en el PR |

## 4. Usa SDD aunque el cambio parezca pequeño

Si se cumple **una sola** de estas condiciones, el cambio pasa por spec y por `revisar-spec`, por pequeño que sea:

- Toca **quién puede hacer qué**: roles, ámbitos o autorización (R-14 de HU-01, HU-02).
- Puede **mostrar o tocar datos de otra privada o de otra vivienda** (RNF-05).
- Toca la **auditoría** o algo que deba dejar rastro (RNF-04).
- Toca **pases, caseta o el modo sin red** (RNF-01, RNF-03).
- Pide, guarda o muestra **datos personales**.
- Fija **reglas sobre el texto de entrada**: normalización, unicidad, límites o caracteres permitidos.
- Cambia **un escenario existente**, un mensaje de error o un contrato de §5 de alguna spec.
- Es **difícil de deshacer**: una migración de base de datos (S7) o un formato que ya usan otros.

En CondominIA esto no tiene excepciones: **toda historia del backlog** sigue SDD (`CLAUDE.md`). El criterio de este documento sirve para el trabajo que **no** es una historia.

## 5. Cómo decidir, paso a paso

1. ¿Es una historia del backlog? → **Spec.**
2. ¿Se cumple alguna condición de §4? → **Spec.**
3. ¿Cambia algo que un usuario o un sistema pueda observar? Si no → **sin spec**, con los tests actuales en verde.
4. ¿Ya hay un escenario que diga qué es lo correcto? Si sí → **sin spec**: arreglo con `fix:`.
5. ¿Se sabe ya lo que se quiere? Si no → **spike** desechable y después se vuelve al paso 1.
6. ¿Se puede verificar con un "Entonces" exacto? Si no → **evals**, no spec.
7. Si llegaste aquí sin decidir, escribe una **spec mínima**: contexto, reglas y escenarios. Omite el contrato de §5 si no cambian tipos ni firmas.

## 6. El camino sin spec también tiene reglas

Saltarse la spec no significa saltarse el resto:

- Se trabaja en la rama de la sesión, con commits pequeños y su prefijo.
- `pnpm run check` en verde, y un test nuevo si el cambio corrige un bug.
- El PR lo revisa el agente `pr-review` y lo aprueba el estudiante.
- **Si durante el cambio aparece una regla** (una decisión que admite dos respuestas razonables), se para: la decisión va a una spec o a una pregunta `P-NN` antes de seguir. Así se encontró P-09 en HU-01.

## 7. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-11-23 | Primera versión, con la evidencia de HU-01 v0.1 a v0.3 |
