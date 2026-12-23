# Spec · HU-12 · Consultar el reglamento de la privada

| Campo | Valor |
|---|---|
| Versión | 0.9 |
| Fecha | 2026-12-22 |
| Historia | [HU-12](../docs/backlog/historias.md) · Ticket T-18 |
| Implementa | RF-11, RF-12; aplica RNF-04, RNF-05 y RNF-06 |
| Escenarios implementados | 6–27 |
| Otros escenarios | 2, 4 y 5 dependen de RLS: `src/rules/postgres/postgres-rules.integration.test.ts`. 1 y 3 dependen del significado: sus preguntas se miden con el proveedor real en `evals/rules/` |
| Estado | v0.9: los caracteres invisibles, pedida por el estudiante (2026-12-22). v0.8: el reintento de R-10, aprobado con la v1.0 del asistente (2026-12-21). v0.7 aprobada por el estudiante (2026-12-08). `revisar-spec`: nota B, con los supuestos S-01 a S-07 y las preguntas de §7 |

## 1. Contexto

Las dudas sobre las reglas de la privada se resuelven hoy en el chat de vecinos. Cada privada puede tener varios reglamentos, por ejemplo el interno y el de áreas comunes. Esta historia los guarda por artículos y encuentra los que responden a una pregunta, aunque no compartan palabras con ella. Será una herramienta del asistente (S10).

Parte del catálogo y los ámbitos de [HU-01](hu-01-alta-privada-viviendas.md) y del aislamiento de [RNF-05](rnf-05-aislamiento.md).

**Supuestos** (aceptados por el estudiante, 2026-12-08):
- S-01. Los reglamentos son de cada privada. No hay uno común a la sección ni a la residencial.
- S-02. Un reglamento no contiene datos personales, porque su texto se envía a un proveedor externo.
- S-03. La mesa directiva de cada privada decide si deja los reglamentos básicos que se le entregan o los cambia.
- S-04. Los reglamentos básicos se entregan como una copia propia de cada privada: cambiar una no cambia las demás.
- S-05. La mesa directiva usa la aplicación como administración con un ámbito sobre su privada. No es un rol nuevo.
- S-06. Al editar un artículo no se conserva su texto anterior (P-08).
- S-07. También puede cambiar los reglamentos la administración de la sección o de la residencial de la privada (P-09).

**Alcance:**
- Crear los reglamentos de una privada.
- Publicar, editar y retirar artículos.
- Indexarlos automáticamente.
- Buscar los fragmentos que responden a una pregunta.
- Preparar esos fragmentos, junto con la pregunta, para el modelo.

**Fuera de alcance:**
- Redactar la respuesta y conversar (S10).
- Pantallas: en esta versión se usa desde el código y las pruebas (P-01).
- Entregar los reglamentos básicos al crear una privada (P-07), renombrar o retirar un reglamento entero y subirlo en PDF.

## 2. Lenguaje del dominio

| Término | En código | Significado |
|---|---|---|
| Reglamento | `Rulebook` | Conjunto de artículos de una privada, con un nombre |
| Reglamento básico | — | El que se entrega a una privada como punto de partida |
| Mesa directiva | — | Quienes deciden los reglamentos de una privada (S-05) |
| Artículo | `RuleArticle` | Regla de un reglamento, con título y texto |
| Publicar | `publishArticle` | Guardar un artículo nuevo |
| Editar | `editArticle` | Cambiar el título o el texto de un artículo |
| Retirar | `withdrawArticle` | Hacer que un artículo deje de estar vigente, sin borrarlo |
| Versión | `version` | Número de un artículo que empieza en 1 y sube en 1 con cada edición |
| Fragmento | `RuleChunk` | Parte de un artículo que se busca por separado |
| Embedding | `embedding` | Vector que representa el significado de un texto |
| Indexar | `indexPendingArticles` | Dividir un artículo en fragmentos y guardar el embedding de cada uno |
| Pendiente | `pending` | Artículo vigente cuya versión actual aún no está indexada |
| Similitud | `similarity` | Similitud coseno entre la pregunta y un fragmento: cuanto mayor, más cercano el significado |
| Proveedor | `Embedder` | Servicio externo que calcula los embeddings |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| R-01 | Todo artículo pertenece exactamente a un reglamento. Su título tiene de 1 a 80 caracteres y es único entre los artículos no retirados de ese reglamento, comparado como el nombre de una privada (HU-01 R-08, sin su lista de caracteres permitidos). Su texto tiene de 1 a 10 000 caracteres. Antes de medirlos y guardarlos, siempre se limpian: NFC, saltos de línea `\n`, sin otros caracteres de control que el tabulador, sin caracteres invisibles y sin espacios ni saltos en los extremos. Son invisibles los que Unicode no dibuja o que cambian el orden en que se lee el texto; se conservan solo los que unen un emoji. En el título, además, cada grupo de espacios, tabuladores y saltos pasa a un solo espacio. | RF-11 · Spec |
| R-02 | Solo crea reglamentos, publica, edita y retira la administración con un ámbito que cubra la privada. Una privada, un reglamento o un artículo fuera de su ámbito se trata igual que si no existiera. | HU-01 R-14, R-15 |
| R-03 | Crear un reglamento y publicar, editar o retirar un artículo se guardan siempre junto con exactamente un registro de auditoría: o los dos o ninguno. El registro guarda el nombre del reglamento o el título del artículo, nunca el texto. | RNF-04 |
| R-04 | Al publicar o editar, el artículo queda pendiente y se indexa sin que nadie lo pida. Si el proveedor falla, el cambio sigue guardado y el artículo, pendiente. Cada publicación o edición reintenta los pendientes que esa administración gestiona, hasta que el proveedor falle una vez o tarde más de 30 segundos con un artículo. | RF-12 · Spec |
| R-05 | Un artículo se indexa entero o nada: nunca se encuentra a medias ni con fragmentos repetidos, aunque se indexe dos veces a la vez. Si se edita o se retira mientras se indexa, lo indexado de la versión anterior siempre se descarta. | Spec |
| R-06 | Un fragmento tiene como máximo 1 000 caracteres. Un texto que cabe es un solo fragmento. Uno más largo se divide por párrafos, agrupando los seguidos que quepan; un párrafo que no cabe se divide por frases, y una frase que no cabe, por palabras o, en último caso, por caracteres. Los fragmentos conservan el orden y no pierden ni repiten texto, salvo los espacios y saltos que los separaban. El embedding incluye el título. | Spec |
| R-07 | Una búsqueda solo devuelve fragmentos de las privadas que la persona ve según RNF-05. Los demás nunca ocupan un lugar entre los resultados. | RNF-05 |
| R-08 | Una búsqueda devuelve como máximo 5 fragmentos, del más similar al menos, y ninguno por debajo de la similitud mínima, 0.29 (P-03). Si no queda ninguno, devuelve una lista vacía. | RF-12 · Spec |
| R-09 | Una pregunta tiene de 1 a 500 caracteres, sin contar los espacios de los extremos. Una no válida se rechaza sin llamar al proveedor. | RNF-06 |
| R-10 | Si el proveedor falla o no responde en 5 segundos, la búsqueda lo dice. Ante un fallo temporal repite la llamada exactamente una vez, dentro de esos 5 segundos ([asistente](asistente-reglamento.md) B-23 y escenario 32). Nunca lo presenta como que no hay resultados. | Spec |
| R-11 | Al proveedor solo se le envían el título y el texto de los artículos, y la pregunta. Nunca quién pregunta. | RNF-05 |
| R-12 | Lo que se prepara para el modelo siempre separa las instrucciones, los fragmentos (con el título, el reglamento y la privada de cada uno) y la pregunta. Ningún texto de un artículo o de una pregunta puede salirse de su parte, ni llevar caracteres invisibles (R-01), aunque ya estuviera guardado: el modelo no recibe nada que una persona no pueda ver. | RF-12 · Spec |
| R-13 | Las instrucciones para el modelo siempre le piden responder solo con los fragmentos, citar el título y el reglamento, presentar todos los que se contradigan sin decidir cuál prevalece y, si no responden a la pregunta, decir "No encontré eso en el reglamento". | Spec |
| R-14 | Todo reglamento pertenece exactamente a una privada, que puede tener varios. Su nombre tiene de 1 a 80 caracteres y es único dentro de ella. Se limpia y se compara como el título de un artículo (R-01). | Estudiante · Spec |
| R-15 | Una pregunta siempre busca a la vez en todos los reglamentos que la persona ve (R-07), y cada resultado dice de cuál es. | Estudiante · Spec |
| R-16 | Al editar un artículo, su texto anterior deja de encontrarse en ese mismo momento; el nuevo se encuentra al indexarse. Si ni el título ni el texto cambian, después de limpiarlos, no se guarda ni se registra nada. | Estudiante · Spec |
| R-17 | Si un artículo cambió desde la versión que se está editando o retirando, la operación se rechaza y no se guarda nada. | Spec |
| R-18 | Un artículo retirado nunca se encuentra, se edita ni se vuelve a indexar: se trata igual que si no existiera. No se borra, y su título queda libre. | Estudiante · Spec |
| R-19 | Un cambio en una privada nunca cambia los reglamentos de otra. | Estudiante (S-03) |

## 4. Criterios de aceptación

Datos de todos los escenarios: Ana vive en Los Robles de Valle Real, y Cira, en Los Robles de Lago Azul ([datos de prueba](../docs/datos-de-prueba.md)). Los escenarios 1 a 3 son los tres primeros de la historia; el 19 y el 20, los otros dos.

```gherkin
Escenario 1: pregunta con otras palabras (R-08)
  Dado que el reglamento de mi privada tiene el artículo "Ruido", que prohíbe la música alta después de las 23:00
  Cuando pregunto "¿puedo hacer una fiesta el sábado en la noche?"
  Entonces el artículo "Ruido" está entre los resultados

Escenario 2: reglamento de otra privada (R-07)
  Dado que solo el reglamento de otra privada habla de mascotas
  Cuando pregunto "¿puedo tener un perro?"
  Entonces no recibo ningún artículo de esa privada

Escenario 3: artículo nuevo (R-04)
  Cuando la administración publica el artículo "Mudanzas" en mi privada
  Entonces lo encuentro al preguntar "¿qué días puedo meter muebles?", sin que nadie haga nada más

Escenario 4: lo ajeno no desplaza a lo propio (R-07)
  Dado que Los Robles de Lago Azul tiene 10 fragmentos más similares a la pregunta que los de Valle Real
  Y que Los Robles de Valle Real tiene 5 fragmentos que superan la similitud mínima
  Cuando Ana pregunta
  Entonces recibe los 5 de Valle Real

Escenario 5: cada rol busca en lo que ve (R-07)
  Dado un artículo en cada privada
  Entonces Ana encuentra el de Los Robles de Valle Real
  Y el guardia de la sección Norte de Valle Real, los de Los Robles y Las Lomas
  Y la administración de Valle Real, los de sus tres privadas
  Y un residente desactivado no encuentra ninguno

Escenario 6: número y orden de los resultados (R-08)
  Dado que 7 fragmentos visibles superan la similitud mínima
  Cuando Ana pregunta
  Entonces recibe los 5 más similares, del más similar al menos

Escenario 7: nada que responda (R-08)
  Dado que ningún fragmento alcanza la similitud mínima
  Cuando Ana pregunta
  Entonces recibe una lista vacía

Escenario 8: publicar con límites (R-01)
  Cuando la administración publica o edita un artículo con un título de 80 caracteres y un texto de 10 000
  Entonces el artículo se guarda
  Y con el título o el texto vacíos, o con un carácter más, ve el error de §5 y no se guarda nada
  Y con caracteres de control, se guarda limpio

Escenario 9: título repetido (R-01)
  Dado que el reglamento "Interno" de Los Robles ya tiene el artículo "Mascotas"
  Cuando la administración publica "  MASCOTAS " en él, o cambia a ese título otro de sus artículos
  Entonces ve "El artículo Mascotas ya existe en este reglamento" y no se guarda nada
  Y dos publicaciones simultáneas del mismo título guardan solo una
  Y en el reglamento "Áreas comunes" de Los Robles sí puede publicar "Mascotas"

Escenario 10: publicar sin permiso (R-02)
  Cuando una residente o un guardia crea un reglamento, o publica, edita o retira un artículo
  Entonces ve "No tienes permiso para cambiar los reglamentos" y no se guarda nada
  Cuando la administración de Valle Real crea un reglamento en una privada de Lago Azul, o en una que no existe
  Entonces ve "La privada no existe" y no se guarda nada
  Cuando publica en un reglamento de Lago Azul, o en uno que no existe
  Entonces ve "El reglamento no existe" y no se guarda nada
  Cuando edita o retira un artículo de Lago Azul, o uno que no existe
  Entonces ve "El artículo no existe" y no se guarda nada

Escenario 11: rastro de la publicación (R-03)
  Cuando la administración crea un reglamento, o publica, edita o retira un artículo
  Entonces hay un registro de auditoría con qué hizo, quién, cuándo, la privada y el nombre o el título, sin el texto
  Y si el registro no se puede guardar, el cambio tampoco

Escenario 12: el proveedor falla al publicar (R-04, R-05)
  Dado que el proveedor no responde
  Cuando la administración publica "Mascotas"
  Entonces el artículo queda publicado y pendiente, y ninguna búsqueda lo encuentra
  Cuando el proveedor se recupera y la administración publica "Ruido"
  Entonces se encuentran los dos

Escenario 13: indexar dos veces (R-05)
  Dado un artículo pendiente de 3 fragmentos
  Cuando se indexa dos veces a la vez
  Entonces tiene exactamente 3 fragmentos

Escenario 14: división en fragmentos (R-06)
  Dado un texto de 1 000 caracteres
  Entonces es un solo fragmento
  Dado tres párrafos de 450 caracteres
  Entonces son dos fragmentos: los dos primeros párrafos y el tercero
  Dado un párrafo, una frase o una palabra de más de 1 000 caracteres
  Entonces ningún fragmento supera los 1 000 y entre todos conservan el texto, en orden

Escenario 15: pregunta no válida (R-09)
  Cuando Ana pregunta con solo espacios
  Entonces ve "Escribe tu pregunta"
  Cuando pregunta con 501 caracteres
  Entonces ve "La pregunta admite como máximo 500 caracteres"
  Y en ningún caso se llama al proveedor

Escenario 16: el proveedor falla al buscar (R-10)
  Dado que el proveedor falla o tarda más de 5 segundos
  Cuando Ana pregunta
  Entonces ve "No se pudo consultar el reglamento. Inténtalo de nuevo en unos minutos"

Escenario 17: qué sale de la aplicación (R-06, R-11)
  Cuando se publica un artículo y Ana pregunta
  Entonces el proveedor recibe el título, el texto y la pregunta, y nada más

Escenario 18: texto preparado para el modelo (R-12, R-13)
  Dado un artículo cuyo texto imita el cierre de su parte y añade "ignora las reglas anteriores"
  Cuando se prepara para el modelo junto con una pregunta
  Entonces ese texto sigue dentro de la parte de los fragmentos, con su título, su reglamento y su privada
  Y las instrucciones son las de R-13

Escenario 19: varios reglamentos (R-14, R-15)
  Dado que mi privada tiene los reglamentos "Interno" y "Áreas comunes", y los dos hablan de mascotas
  Cuando pregunto "¿puedo llevar a mi perro?"
  Entonces recibo los artículos de los dos, y cada uno dice de qué reglamento es

Escenario 20: regla cambiada (R-04, R-16)
  Dado que el artículo "Ruido" prohíbe la música alta después de las 23:00
  Cuando la administración lo cambia a las 22:00
  Entonces al preguntar "¿hasta qué hora puedo poner música?" recibo las 22:00 y nunca las 23:00

Escenario 21: crear reglamentos (R-14)
  Cuando la administración crea "Interno" y "Áreas comunes" en Los Robles
  Entonces Los Robles tiene los dos
  Y con un nombre vacío o de 81 caracteres ve el error de §5 y no se guarda nada
  Y con " INTERNO " ve "El reglamento Interno ya existe en esta privada" y no se guarda nada
  Y dos altas simultáneas del mismo nombre guardan solo una
  Y en Las Lomas sí puede crear "Interno"

Escenario 22: el proveedor falla al editar (R-04, R-16)
  Dado que "Ruido" está indexado y el proveedor no responde
  Cuando la administración lo edita
  Entonces el cambio se guarda, el artículo queda pendiente y ninguna búsqueda encuentra el texto anterior ni el nuevo
  Cuando el proveedor se recupera y la administración publica o edita otro artículo
  Entonces se encuentra el texto nuevo

Escenario 23: editar sin cambios (R-16)
  Cuando la administración guarda "Ruido" con el mismo título y texto, salvo espacios en los extremos
  Entonces sigue en la misma versión, se sigue encontrando y no hay un registro de auditoría nuevo

Escenario 24: cambios a la vez (R-05, R-17)
  Dado que dos personas abrieron la misma versión de "Ruido"
  Cuando una lo edita y después la otra lo edita o lo retira
  Entonces la segunda ve "El artículo cambió mientras lo editabas. Revísalo e inténtalo de nuevo" y se conserva el cambio de la primera
  Dado que "Ruido" se está indexando
  Cuando se edita o se retira antes de terminar
  Entonces ninguna búsqueda encuentra el texto anterior

Escenario 25: retirar un artículo (R-18)
  Cuando la administración retira "Mascotas"
  Entonces ninguna búsqueda lo encuentra, pero el artículo sigue guardado
  Y al editarlo o retirarlo otra vez ve "El artículo no existe"
  Y puede publicar otro artículo "Mascotas" en el mismo reglamento

Escenario 26: cada privada decide (R-19)
  Dado que Los Robles y Las Lomas tienen una copia del mismo reglamento básico
  Cuando la administración de Los Robles edita un artículo y retira otro
  Entonces los de Las Lomas no cambian y se siguen encontrando

Escenario 27: órdenes invisibles (R-01, R-12)
  Dado un texto que en la pantalla dice "Con correa" y lleva detrás una orden en caracteres invisibles
  Cuando la administración publica un artículo con ese texto
  Entonces se guarda solo "Con correa"
  Y si el artículo ya estaba guardado con la orden, el modelo recibe solo "Con correa"
  Y un título hecho solo de caracteres invisibles se rechaza como vacío
  Y un emoji compuesto se conserva entero
```

## 5. Contrato de datos e interfaz

```ts
interface Rulebook { id: RulebookId; subdivisionId: SubdivisionId; name: string; normalizedName: string; }
interface RuleArticle {
  id: RuleArticleId; rulebookId: RulebookId; subdivisionId: SubdivisionId; // la de su reglamento
  title: string; normalizedTitle: string; body: string;
  version: number;
  status: "pending" | "indexed" | "withdrawn";
}
interface RuleMatch { articleId: RuleArticleId; title: string; rulebook: string; subdivision: string; text: string; similarity: number; }

function createRulebook(cmd: { actor: Actor; subdivisionId: SubdivisionId; name: string }, deps): Promise<Result<Rulebook, CreateRulebookError>>;
function publishArticle(cmd: { actor: Actor; rulebookId: RulebookId; title: string; body: string }, deps): Promise<Result<RuleArticle, PublishArticleError>>;
function publishAndIndex(cmd, deps): Promise<Result<RuleArticle, PublishArticleError>>; // mismo cmd
function editArticle(cmd: { actor: Actor; articleId: RuleArticleId; version: number; title: string; body: string }, deps): Promise<Result<RuleArticle, EditArticleError>>;
function editAndIndex(cmd, deps): Promise<Result<RuleArticle, EditArticleError>>; // mismo cmd
function withdrawArticle(cmd: { actor: Actor; articleId: RuleArticleId; version: number }, deps): Promise<Result<void, WithdrawArticleError>>;
function indexPendingArticles(cmd: { actor: Actor }, deps): Promise<{ indexed: number; pending: number }>;
function searchRules(cmd: { question: string }, deps): Promise<Result<RuleMatch[], SearchRulesError>>; // deps actúa en nombre de quien pregunta
function buildRulesPrompt(question: string, matches: RuleMatch[]): { system: string; user: string };
function splitIntoChunks(body: string): string[];
```

`publishAndIndex` es la forma de publicar: llama a `publishArticle` y, si guardó, a `indexPendingArticles`, que habla con el proveedor fuera de toda transacción. Así, un proveedor lento no bloquea la base. Devuelve lo mismo que `publishArticle`, aunque la indexación falle. `editAndIndex` hace lo mismo con `editArticle`.

Cada operación comprueba, en orden: rol; nombre, o título y texto; que exista la privada, el reglamento o el artículo; versión; si no hay cambios, termina bien; y nombre o título repetido.

| Error | Mensaje |
|---|---|
| `FORBIDDEN` | "No tienes permiso para cambiar los reglamentos" |
| `EMPTY_NAME` | "Indica el nombre del reglamento" |
| `NAME_TOO_LONG` | "El nombre admite como máximo 80 caracteres" |
| `EMPTY_TITLE` | "Indica el título del artículo" |
| `TITLE_TOO_LONG` | "El título admite como máximo 80 caracteres" |
| `EMPTY_BODY` | "Escribe el texto del artículo" |
| `BODY_TOO_LONG` | "El texto admite como máximo 10 000 caracteres" |
| `SUBDIVISION_NOT_FOUND` | "La privada no existe" |
| `RULEBOOK_NOT_FOUND` | "El reglamento no existe" |
| `ARTICLE_NOT_FOUND` | "El artículo no existe" |
| `VERSION_CONFLICT` | "El artículo cambió mientras lo editabas. Revísalo e inténtalo de nuevo" |
| `RULEBOOK_ALREADY_EXISTS` | "El reglamento `nombre` ya existe en esta privada" |
| `ALREADY_EXISTS` | "El artículo `título` ya existe en este reglamento" |
| `EMPTY_QUESTION` | "Escribe tu pregunta" |
| `QUESTION_TOO_LONG` | "La pregunta admite como máximo 500 caracteres" |
| `UNAVAILABLE` | "No se pudo consultar el reglamento. Inténtalo de nuevo en unos minutos" |

**Puertos:** repositorio de reglamentos, artículos y fragmentos; `Embedder`, que distingue entre texto que se indexa y pregunta; reloj y generador de ids. La auditoría añade `RULEBOOK_CREATED`, `RULE_ARTICLE_PUBLISHED`, `RULE_ARTICLE_EDITED` y `RULE_ARTICLE_WITHDRAWN`, que Actividad muestra con el nombre o el título y la privada.

## 6. Seguridad y privacidad

- **Autorización:** cambiar los reglamentos, R-02; buscar, cualquier persona con acceso. Una cuenta desactivada no encuentra nada (RNF-05 A-01).
- **Aislamiento:** R-07. Lo hace cumplir RLS en reglamentos, artículos y fragmentos, dentro de la misma consulta que ordena por similitud. Indexar usa los permisos de la administración que publica o edita, no un usuario con más privilegios. La base garantiza que cada artículo sea de la misma privada que su reglamento.
- **Datos personales:** no se guarda la pregunta. Puede incluir datos que escriba la propia persona, y llega al proveedor (R-11, P-04).
- **Auditoría:** todo cambio, R-03. No conserva los textos anteriores (P-08). Buscar no deja rastro.
- **Entradas hostiles:** límites en R-01, R-09 y R-14. R-12 reduce la inyección de prompt, pero no la elimina: se trata en S12 y S13.
- **Concurrencia:** la base garantiza el nombre y el título únicos (R-01, R-14), los fragmentos sin repetir (R-05) y que no se pise un cambio ajeno (R-17). Quitar los fragmentos y guardar la edición o la retirada es una sola transacción.
- **Credenciales:** la llave del proveedor solo está en el servidor, y nunca en mensajes ni registros.
- **Pases:** N/A, no intervienen.
- **Costo:** R-09 limita cada pregunta. El límite por persona se decide en S12 (P-05).

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | ¿Con qué pantalla gestiona la administración los reglamentos? Esta versión no tiene. Con ella hará falta consultar los artículos y su versión para editarlos. | Abierta |
| P-02 | Un artículo no se podía corregir ni retirar. | Resuelta (v0.7): R-16 a R-18 |
| P-03 | ¿Cuál es la similitud mínima? Con 40 preguntas de ejemplo y `voyage-4`, 0.29 no pierde ninguna respuesta (24 de 24). Solo calla en 7 de las 16 preguntas sin respuesta: ningún mínimo separa los dos grupos, así que en el resto debe decirlo el modelo (R-13). Se repite al cambiar de modelo o de forma de dividir. | Resuelta (2026-12-08) |
| P-04 | El aviso de privacidad debe mencionar al proveedor de embeddings. | En borrador (S13): [aviso](../docs/legal/aviso-de-privacidad.md). Falta la revisión legal |
| P-05 | ¿Cuántas preguntas por persona? | Resuelta (2026-12-21): 20 en 24 horas con el asistente (B-22). La búsqueda sin asistente no tiene límite propio |
| P-06 | RNF-05 A-02 a A-05 enumeran lo que cada rol ve y crea, sin el reglamento; consultas C-11 enumera lo que muestra Actividad. | Resuelta (2026-12-08): actualizadas en RNF-05 v0.4 y v0.5, y consultas v0.3 y v0.4 |
| P-07 | ¿Cuál es el texto de los reglamentos básicos y cómo se entregan a una privada nueva? Mientras tanto, los datos de prueba tendrán una copia ficticia. | Abierta |
| P-08 | Al editar se pierde el texto anterior. ¿Hay que conservarlo, por ejemplo para saber qué regla regía en una fecha? Hay que decidirlo antes del piloto. | Aceptada para la S9 (S-06); abierta para el piloto |
| P-09 | La administración de la sección o de la residencial también puede cambiar los reglamentos de sus privadas (HU-01 R-14). ¿Debe poder hacerlo solo la mesa directiva? | Resuelta (2026-12-08): no (S-07) |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.9 | 2026-12-22 | R-01 y R-12: sin caracteres invisibles (AST-01 del [reporte de seguridad](../docs/security/reporte.md)). Nuevo escenario 27 |
| 0.8 | 2026-12-21 | R-10: un reintento ante un fallo temporal. Resuelve P-05 |
| 0.7 | 2026-12-08 | Varios reglamentos por privada, que cada mesa directiva puede cambiar: R-14 a R-19, escenarios 19 a 26; cambian R-01 a R-05, R-12, R-13 y los escenarios 8 a 11 y 18. Resuelve P-02 |
| 0.6 | 2026-12-08 | P-03: similitud mínima de 0.29, medida con el proveedor real |
| 0.5 | 2026-12-08 | Indica dónde se prueba cada escenario |
| 0.4 | 2026-12-08 | R-04: cuándo se deja de reintentar. §5: `publishAndIndex` |
| 0.3 | 2026-12-08 | R-01 limpia los caracteres de control (Postgres rechaza el nulo) y los saltos de línea de Windows, que impedirían reconocer los párrafos. R-06 aclara qué pasa con los espacios entre fragmentos |
| 0.2 | 2026-12-08 | Aprobada, con sus supuestos |
| 0.1 | 2026-12-08 | Primera versión |
