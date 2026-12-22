# Spec · Consultas · Dashboards y tablas

| Campo | Valor |
|---|---|
| Versión | 0.5 |
| Fecha | 2026-12-08 |
| Historia | Transversal: muestra los datos de [HU-01](hu-01-alta-privada-viviendas.md) y [HU-02](hu-02-residentes-guardias.md) · Tickets T-01 y T-02 |
| Implementa | RF-01 (parcial: consulta); aplica RNF-04 y RNF-05 |
| Estado | Pantallas aprobadas por el estudiante con una maqueta (2026-12-08). `revisar-spec`: nota B, con los supuestos S-01 y S-02 y las preguntas de §7 |
| Código | `src/dashboards/`, `src/api/` y `src/client/` · verificación: `pnpm run check`, `pnpm run test:integration` y, con los E2E de la S8, Playwright |

## 1. Contexto

[RNF-05](rnf-05-aislamiento.md) decide qué **filas** ve cada persona. Esta spec decide qué **pantallas** abre cada rol y qué **muestra** cada una, porque incluyen correos y auditoría.

**Supuestos** (aceptados por el estudiante, 2026-12-08):
- S-01. La búsqueda distingue acentos: "alamos" no encuentra "Los Álamos" (P-01).
- S-02. Las fechas se muestran en la hora del centro de México (P-02).

**Alcance:** Inicio de cada rol; tablas de privadas, viviendas, cuentas y actividad; y los formularios de alta de HU-01, solo en cómo reciben los datos y muestran los errores. Sus reglas son las de HU-01.

**Fuera de alcance:** invitar y desactivar cuentas desde la interfaz (HU-02), la bitácora de accesos (HU-11) y quién hizo cada acción (P-03).

## 2. Lenguaje del dominio

Los términos son los de HU-01 y HU-02.

| Término | En código | Significado |
|---|---|---|
| Pantalla | `PagePath` | Dirección de la web que necesita sesión |
| Actividad | `ActivityItem` | Registros de auditoría que la persona puede ver. No es la bitácora de accesos de HU-11 |
| Cifra | `Counts` | Cantidad que se muestra en Inicio |
| Lugar | — | Dónde actúa una cuenta: "`privada`, vivienda `identificador`" (residente) o "Sección `nombre`" (guardia). Es su asignación (HU-02) |
| Página | `Paged` | Grupo de hasta 20 filas de una tabla |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| C-01 | Entre las personas con acceso ([acceso](acceso.md), L-04), Inicio y Asistente ([asistente](asistente-reglamento.md)) los abren todos los roles; privadas y viviendas, solo administración y guardia; cuentas y actividad, solo administración. Quien abre una pantalla que no es de su rol ve "No tienes permiso". Sin sesión o sin acceso se aplica acceso L-04 y L-05. | RNF-05 · HU-11 esc. 4 |
| C-02 | El menú muestra exactamente las pantallas que el rol puede abrir. Cada pantalla lo comprueba de nuevo. | Spec |
| C-03 | Una tabla, una cifra o una búsqueda nunca incluye filas que la persona no ve según RNF-05. | RNF-05 |
| C-04 | En Cuentas, de cada una se muestran exactamente su correo, rol, lugar y estado. Nunca el código de activación ni su huella. | HU-02 R-12 |
| C-05 | La actividad se muestra de la más reciente a la más antigua y es de solo lectura: ninguna pantalla la edita ni la borra. | RNF-04 |
| C-06 | Cada tabla muestra como máximo 20 filas por página. Una página que no es un número positivo es la 1; una mayor que la última es la última. | Spec |
| C-07 | La búsqueda ignora mayúsculas y espacios en los extremos, encuentra el texto en cualquier posición y usa sus primeros 80 caracteres. Ningún carácter es comodín. Busca en el nombre (privadas), el identificador (viviendas), el correo (cuentas) y la privada o el correo (actividad). | Spec |
| C-08 | Una tabla sin filas siempre lo dice: "Sin resultados" si se buscó algo; si no, "Todavía no hay privadas", "Todavía no hay viviendas", "Todavía no hay cuentas" o "Todavía no hay actividad". | Spec |
| C-09 | El Inicio de la administración muestra: las cifras de privadas, viviendas y cuentas activas; "Requiere tu atención", con las invitaciones sin activar y un enlace a Cuentas, o "Nada pendiente"; y las 5 actividades más recientes. | Spec |
| C-10 | El Inicio del guardia muestra las cifras de privadas y viviendas, y las primeras 20 privadas de su sección con sus viviendas. El de la persona residente muestra su vivienda, su privada y su sección. | Spec |
| C-11 | Privadas muestra nombre, "residencial / sección" y número de viviendas. Viviendas muestra identificador, privada y sección. Actividad muestra qué se hizo (en un lote, con cuántas viviendas), sobre qué privada, reglamento o artículo (con su privada) o correo, y cuándo. | Spec |
| C-12 | "Nueva privada" lo ve solo la administración con un ámbito que cubra alguna sección; "Agregar viviendas", toda la administración que vea alguna privada. | HU-01 R-14 |
| C-13 | Las viviendas de un lote se escriben una por línea; las líneas vacías no cuentan. Un formulario rechazado conserva lo escrito, salvo la contraseña, y muestra todos los errores. | HU-01 R-06 |
| C-14 | Si una pantalla no puede leer sus datos, muestra "No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos" y la opción de reintentar, sin detalles del fallo. | Spec |

## 4. Criterios de aceptación

Datos de todos los escenarios: los [datos de prueba](../docs/datos-de-prueba.md).

```gherkin
Escenario 1: cada rol abre sus pantallas (C-01, C-02)
  Dado una administración, un guardia y una residente
  Entonces la administración puede abrir todas
  Y el guardia puede abrir Inicio, Privadas, Viviendas y Asistente
  Y la residente solo puede abrir Inicio y Asistente

Escenario 2: pantalla sin permiso (C-01, C-02)
  Cuando un guardia escribe la dirección de Cuentas
  Entonces ve "No tienes permiso" y ningún dato

Escenario 3: las cifras son las de cada persona (C-03)
  Cuando la administración de Valle Real abre Inicio
  Entonces ve 3 privadas, 95 viviendas, 5 cuentas activas y 1 invitación sin activar
  Y la de la sección Norte ve 2 privadas y 65 viviendas

Escenario 4: buscar no salta el aislamiento (C-03, C-07)
  Cuando la administración de Valle Real busca "ROBLES" en Privadas
  Entonces ve exactamente una privada, la suya, con 41 viviendas

Escenario 5: las cuentas sin secretos (C-04)
  Cuando la administración de Valle Real abre Cuentas
  Entonces ve 8 cuentas con correo, rol, lugar y estado, y nada más

Escenario 6: actividad reciente primero (C-05)
  Cuando la administración de Valle Real abre Actividad
  Entonces la primera es la invitación de "eva@valle-real.example"

Escenario 7: páginas (C-06)
  Dado que hay 95 viviendas
  Cuando la administración abre la página 5 de Viviendas
  Entonces ve 15 filas
  Y con la página 99 ve lo mismo
  Y con la página "-1" o "hola" ve la primera

Escenario 8: el texto buscado es literal (C-07)
  Cuando la administración busca "%" en Cuentas
  Entonces no ve ninguna cuenta

Escenario 9: sin filas (C-08)
  Cuando la administración busca "zzz" en Privadas
  Entonces ve "Sin resultados"

Escenario 10: espacios y longitud de la búsqueda (C-07)
  Cuando la administración busca "  robles  "
  Entonces ve lo mismo que con "robles"
  Y un texto de 81 caracteres busca lo mismo que sus primeros 80

Escenario 11: tabla vacía sin buscar (C-08)
  Dado una administración cuyo ámbito no tiene ninguna privada
  Cuando abre Privadas
  Entonces ve "Todavía no hay privadas"

Escenario 12: Inicio de la administración (C-09)
  Cuando la administración de Valle Real abre Inicio
  Entonces ve las cifras, "1 invitación sin activar" con un enlace a Cuentas, y 5 actividades
  Y la de Lago Azul, que no tiene invitaciones, ve "Nada pendiente"

Escenario 13: Inicio de guardia y de residente (C-10)
  Cuando el guardia de la sección Norte de Valle Real abre Inicio
  Entonces ve 2 privadas, 65 viviendas, y Las Lomas con 24 y Los Robles con 41
  Cuando la residente "ana@valle-real.example" abre Inicio
  Entonces ve la vivienda 1 de Los Robles, sección Norte, y ninguna otra

Escenario 14: contenido de las tablas (C-05, C-11)
  Cuando la administración de Valle Real busca "Las Lomas" en Privadas
  Entonces ve "Las Lomas", "Valle Real / Norte" y 24
  Cuando busca "lomas" en Actividad
  Entonces ve el alta de 24 viviendas y la de la privada, sin opción de cambiarlas

Escenario 15: quién ve los formularios (C-12)
  Dado la administración de la privada Los Robles y un guardia
  Entonces la administración ve "Agregar viviendas" y no "Nueva privada"
  Y el guardia no ve ninguno

Escenario 16: lote rechazado (C-13)
  Dado que las viviendas 1 a 7 ya existen en Los Robles
  Cuando la administración escribe las siete, una por línea y con una línea vacía
  Entonces ve los siete errores, en orden
  Y el formulario conserva lo que escribió

Escenario 17: los datos no llegan (C-14)
  Dado que la base de datos no responde
  Cuando una persona abre Viviendas
  Entonces ve "No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos"
  Cuando la base vuelve y la persona reintenta
  Entonces ve sus viviendas
```

## 5. Contrato de datos e interfaz

```ts
type PagePath = "/" | "/subdivisions" | "/units" | "/accounts" | "/activity";
function canOpen(role: Role, path: PagePath): boolean;

interface ListParams { q: string; page: number; }
interface Paged<T> { rows: T[]; total: number; page: number; pages: number; }

interface Counts { subdivisions: number; units: number; activeAccounts: number; invitations: number; }
interface SubdivisionRow { id: SubdivisionId; name: string; section: string; residential: string; units: number; }
interface UnitRow { id: UnitId; label: string; subdivision: string; section: string; }
interface AccountRow {
  id: UserId; email: string; role: "resident" | "guard"; status: AccountStatus;
  unit: string | null; subdivision: string | null; // solo de residentes
  section: string;
}
interface ActivityItem {
  id: string; action: (AuditEntry | AccountAuditEntry | RuleAuditEntry)["action"]; occurredAt: Date;
  subject: string; units: number | null; // units: solo de un lote
}
```

Errores: "No tienes permiso" (C-01) y el de C-14. Las consultas reciben un `transact` de `asUser`, como el resto.

## 6. Seguridad y privacidad

- **Autorización:** C-01 y C-02. Una cuenta desactivada no abre ninguna (acceso L-04).
- **Aislamiento:** C-03. Las consultas no filtran por ámbito: lo hace RLS.
- **Datos personales:** el correo, solo a la administración, en Cuentas y en Actividad, para reconocer la cuenta: el registro de auditoría sigue guardando su id (HU-02 R-13). Nunca junto al código de activación (C-04). Al buscar por correo, este queda en la dirección: en el historial del navegador y en los registros del servidor. Se acepta hasta la S13 (P-04). La retención no cambia: no guarda datos nuevos.
- **Auditoría:** solo lectura (C-05). Consultar no deja rastro.
- **Entradas hostiles:** C-06 y C-07. El texto viaja como parámetro de SQL.
- **Concurrencia:** N/A, las consultas solo leen; las altas son las de HU-01 (R-12).
- **Credenciales:** la contraseña nunca vuelve al formulario (C-13).
- **Pases y costo del asistente:** N/A, no intervienen. El límite de operaciones por persona es P-06 de HU-01.

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | ¿La búsqueda debe ignorar acentos? | Abierta |
| P-02 | ¿Cada residencial tiene su zona horaria? | Abierta |
| P-03 | La actividad no dice quién la hizo: el registro guarda su id y la administración no tiene nombre ni correo visible. | Abierta |
| P-04 | El correo buscado queda en la dirección. ¿Se busca de otra forma? | Aceptado por ahora; revisar en S13 |
| P-05 | El PRD solo pide dar de alta (RF-01): no contempla consultar el catálogo, las cuentas ni la actividad. | Cambio pendiente del PRD |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.5 | 2026-12-08 | C-01 y escenario 1: el Asistente lo abren todos los roles |
| 0.4 | 2026-12-08 | C-11: Actividad muestra también los reglamentos creados y los artículos editados o retirados |
| 0.3 | 2026-12-08 | C-11: Actividad muestra los artículos publicados ([HU-12](hu-12-reglamento.md)) |
| 0.2 | 2026-12-08 | Corrige `revisar-spec` (nota C): contenido de cada pantalla (C-09 a C-12), formularios (C-13) y fallos (C-14); C-01 ya no choca con [acceso](acceso.md) |
| 0.1 | 2026-12-08 | Primera versión |
