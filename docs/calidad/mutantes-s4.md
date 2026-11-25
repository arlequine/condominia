# Mutantes vivos al cierre de la S4

Clasificación de los mutantes que sobreviven a `npm run mutation` en `sesion-04-tdd`, como pide [ADR-0002](../adr/0002-mutation-testing.md). Se actualiza cuando un PR cambia la lista.

**Puntuación:** 93.19 % (465 muertos y 34 vivos de 499). Corte: 85 %.

**Clases:**
- **Hueco real:** falta un test; queda dicho cuál.
- **Equivalente:** no cambia nada observable desde el nivel que prueba esa pieza.
- **Fuera de alcance:** detalles internos de un doble de prueba.

## HU-02, a medio implementar (17)

| Archivo:línea | Mutante | Clase | Qué lo matará |
|---|---|---|---|
| `invite-resident.ts:9` (×3) y `:40` | El cálculo de las 72 h | Hueco real | Escenarios 28 y 29 (vigencia del código) |
| `invite-resident.ts:48`, `:52` | El registro de auditoría vacío o sin `action` | Hueco real | Escenario 25 (la invitación deja rastro) |
| `email.ts:3` (×4) | Variantes de la regex de los extremos | Hueco real | Escenario 18 (espacio interno) y un test de unidad de `normalizeEmail` con varios espacios Unicode |
| `in-memory-accounts.ts:78` | `matches` siempre `true` | Hueco real | Escenario 27 (código incorrecto) |
| `in-memory-accounts.ts:38`, `:42` | Filtro por rol → `true` | Equivalente | Un guardia no tiene `unitId` ni un residente `sectionId`: el filtro siguiente ya los excluye |
| `in-memory-accounts.ts:74` (×2), `:92`, `:95` | Códigos e ids del doble | Fuera de alcance | — |

## HU-01 (17)

| Archivo:línea | Mutante | Clase | Motivo |
|---|---|---|---|
| `create-unit-batch.ts:147` | Quitar el `.filter` de la carrera | **Hueco real** | Una carrera con un lote donde solo una parte choca. El escenario 13 usa un lote de una vivienda. Queda para la siguiente versión de la spec de HU-01 |
| `create-subdivision.ts:76` | `?? → &&` | **Hueco real** | Carrera con un nombre que difiere solo en mayúsculas (`"las palmas"` contra `"Las Palmas"`). Misma versión de la spec |
| `authorization.ts:9, 10, 17, 18, 19` | `kind === … → true` | Equivalente | Haría falta que un id de sección coincidiera con uno de residencial o de privada. Supuesto: los ids no se repiten entre tipos (UUID en S7) |
| `create-subdivision.ts:53` (×2) | Quitar la consulta previa | Equivalente | El guardado atómico detecta el duplicado y devuelve el mismo error (R-12). La consulta previa es una optimización |
| `create-subdivision.ts:76` | `winner?.name → winner.name` | Equivalente | Solo cambia si el ganador desaparece entre el choque y la consulta; HU-01 no tiene bajas |
| `create-unit-batch.ts:67` (×2) | Añadir `""` a `seen` | Equivalente | Un identificador vacío se rechaza como `EMPTY` antes de mirar duplicados |
| `in-memory-catalog.ts:26, 27, 113, 116` | Estado inicial, ids y reloj del doble | Fuera de alcance | La suite de contrato compara contra una línea base relativa; endurecerla queda para la S7 (hallazgo F11 de la revisión) |
| `in-memory-catalog.ts:59` | Sección ausente → `false` | Fuera de alcance | Solo se alcanza guardando una privada en una sección inexistente, que el caso de uso nunca hace. Se revisa con el adaptador de la S7 |

## Historial

| Fecha | Puntuación | Cambio |
|---|---|---|
| 2026-11-24 | 85.68 % | Primera medición: 56 vivos de 391, solo HU-01 |
| 2026-11-24 | 93.42 % | HU-01 con escenarios 49 a 54, tests de unidad y suite de contrato |
| 2026-11-24 | 93.19 % | HU-02 con los escenarios 1, 4, 5 y 38, y aserciones de `reason` en HU-01 (hallazgo F5) |
