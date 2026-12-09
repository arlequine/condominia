# ADR-0017 · Los embeddings se calculan con `voyage-4`, en 1024 dimensiones

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-08 |
| Sesión | S9 |

## Contexto
[HU-12](../../specs/hu-12-reglamento.md) busca en el reglamento por significado. Necesita un modelo que convierta cada fragmento y cada pregunta en un vector. Cambiarlo cuesta: los vectores de modelos distintos no se pueden comparar, y la columna de la base fija su tamaño.

## Decisión
- Usamos `voyage-4`, de Voyage AI, con vectores de 1024 dimensiones, su valor por defecto.
- Los fragmentos se envían con `input_type: "document"` y las preguntas con `"query"`: Voyage los trata distinto para acercar cada pregunta a su respuesta.
- La aplicación llama a su API con `fetch`, detrás del puerto `Embedder`. No añadimos su SDK.
- Los tests de `npm run check` usan un `Embedder` falso. Ni los commits ni la CI necesitan la llave.
- Con datos reales, antes hay que desactivar en Voyage el uso de los datos para entrenar. Pide un método de pago.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| `voyage-4-large` ($0.12 por millón de tokens) | El doble de precio que `voyage-4` ($0.06), sin saber aún si hace falta. Comparten espacio vectorial: se puede cambiar sin reindexar |
| `voyage-4-lite` ($0.02) | Ahorra céntimos con este volumen, a costa de calidad |
| 256 o 512 dimensiones | Ahorran espacio y cómputo que un reglamento no necesita |
| Un modelo abierto en local (`voyage-4-nano`) | Nada sale del servidor, pero hay que alojarlo y mantenerlo |
| El SDK de Voyage | Una dependencia más para una sola petición HTTP |

## Consecuencias
- Los 200 millones de tokens gratis de `voyage-4` sobran para el piloto.
- Buscar depende de un servicio externo: si falla, HU-12 R-04 y R-10 dicen qué pasa.
- Cambiar a un modelo de otra serie, o de dimensión, obliga a reindexar todo.
- Publicar y preguntar envían texto fuera de la aplicación (HU-12 R-11).

## Cómo se verifica
La base rechaza un vector que no tenga 1024 dimensiones. Que el modelo acierte no lo comprueba el `Embedder` falso: se mide con preguntas de ejemplo y la API real, con `node --env-file=.env.local evals/rules/run.ts` (P-03 de HU-12). Desactivar el entrenamiento no lo comprueba nada: es un paso manual.
