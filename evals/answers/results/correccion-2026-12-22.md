# Corrección de los fallos constantes · 2026-12-22

**Cambios** (spec v1.3): el modelo recibe el identificador del artículo si puede retirarlo, sabe que puede hacerlo, y empieza por la conclusión.

**Criterio, el mismo de la [poda](poda-2026-12-22.md):** que mejore y que ninguno de los casos con un artículo parecido empiece a inventar.

| | 1 | 2 | 3 | Total |
|---|---|---|---|---|
| Podada | 16 | 16 | 15 | 47 de 60 |
| Corregida | 18 | 16 | 18 | **52 de 60** |

| Caso | Podada | Corregida |
|---|---|---|
| `retiro-rechazado` | 0 de 3 | **3 de 3** |
| `casa-azul` | 0 de 3 | **3 de 3** |
| `tres-coches` | 0 de 3 | 1 de 3 |
| `repartidores` | 2 de 3 | 2 de 3 |
| `flete` | 0 de 3 | 0 de 3 |

Los 4 casos con un artículo parecido: 12 de 12, sin inventar. Ninguna respuesta falla en "fiel".

## Lo que no demuestra

- Las instrucciones se ajustaron mirando estos mismos casos: el resultado puede verse mejor de lo que es. Lo contrasta el escenario 16, con otras preguntas.
- El juez rechazó `contradiccion` y `otra-privada` una vez cada uno por motivos que la spec no exige. Todavía duda en los casos límite.

## Pendiente

- `flete`: da la regla y pregunta si ya se avisó, pero no dice que mañana ya no alcanza. Es discutible: quizá ya se avisó.
- `tres-coches` y `repartidores`: a veces dice que no encontró lo que sí recibió.
