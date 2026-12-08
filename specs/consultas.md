# Spec · Consultas · Dashboards y tablas

| Campo | Valor |
|---|---|
| Versión | 0.1 |
| Fecha | 2026-12-08 |
| Historia | Transversal: muestra los datos de [HU-01](hu-01-alta-privada-viviendas.md) y [HU-02](hu-02-residentes-guardias.md) · Tickets T-01 y T-02 |
| Implementa | RF-01 (parcial: consulta); aplica RNF-04 y RNF-05 |
| Estado | Pantallas aprobadas por el estudiante con una maqueta (2026-12-08). Pendiente de pasar por `revisar-spec` |
| Código | `src/dashboards/` y `src/app/(app)/` · verificación: `npm run check`, `npm run test:integration` y, con los E2E de la S8, Playwright |

## 1. Contexto

[RNF-05](rnf-05-aislamiento.md) decide qué **filas** ve cada persona. Esta spec decide qué **pantallas** abre cada rol y qué **columnas** muestran, porque incluyen correos y auditoría.

**Supuestos:**
- S-01. La búsqueda distingue acentos: "alamos" no encuentra "Los Álamos" (P-01).
- S-02. Las fechas se muestran en la hora del centro de México (P-02).

**Alcance:** Inicio de cada rol y tablas de privadas, viviendas, cuentas y actividad.

**Fuera de alcance:** invitar y desactivar cuentas desde la interfaz (HU-02), la bitácora de accesos (HU-11) y quién hizo cada acción (P-03).

## 2. Lenguaje del dominio

Los términos son los de HU-01 y HU-02.

| Término | En código | Significado |
|---|---|---|
| Pantalla | `PagePath` | Dirección de la web que necesita sesión |
| Actividad | `ActivityItem` | Registros de auditoría que la persona puede ver. No es la bitácora de accesos de HU-11 |
| Página | `Paged` | Grupo de hasta 20 filas de una tabla |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| C-01 | Inicio lo abren todos los roles; privadas y viviendas, solo administración y guardia; cuentas y actividad, solo administración. Cualquier otro caso ve "No tienes permiso". | RNF-05 · HU-11 esc. 4 |
| C-02 | El menú muestra exactamente las pantallas que el rol puede abrir. Cada pantalla lo comprueba de nuevo. | Spec |
| C-03 | Una tabla, una cifra o una búsqueda nunca incluye filas que la persona no ve según RNF-05. | RNF-05 |
| C-04 | De una cuenta se muestran exactamente su correo, rol, lugar y estado. Nunca el código de activación ni su huella. | HU-02 R-12 |
| C-05 | La actividad se muestra de la más reciente a la más antigua y es de solo lectura. | RNF-04 |
| C-06 | Cada tabla muestra como máximo 20 filas por página. Una página que no es un número positivo es la 1; una mayor que la última es la última. | Spec |
| C-07 | La búsqueda ignora mayúsculas y espacios en los extremos, encuentra el texto en cualquier posición y usa sus primeros 80 caracteres. Ningún carácter es comodín. Busca en el nombre (privadas), la etiqueta (viviendas), el correo (cuentas) y la privada o el correo (actividad). | Spec |
| C-08 | Una tabla sin filas lo dice: "Sin resultados" si se buscó algo; si no, que todavía no hay datos. | Spec |

## 4. Criterios de aceptación

Datos de todos los escenarios: los [datos de prueba](../docs/datos-de-prueba.md).

```gherkin
Escenario 1: cada rol abre sus pantallas (C-01, C-02)
  Dado una administración, un guardia y una residente
  Entonces la administración puede abrir todas
  Y el guardia puede abrir Inicio, Privadas y Viviendas
  Y la residente solo puede abrir Inicio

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
```

## 5. Contrato de datos e interfaz

```ts
type PagePath = "/" | "/subdivisions" | "/units" | "/accounts" | "/activity";
function canOpen(role: Role, path: PagePath): boolean;

interface ListParams { q: string; page: number; }
interface Paged<T> { rows: T[]; total: number; page: number; pages: number; }
```

Error: "No tienes permiso". Las consultas reciben un `transact` de `asUser`, como el resto.

## 6. Seguridad y privacidad

- **Autorización:** C-01 y C-02. Una cuenta desactivada no abre ninguna (acceso L-04).
- **Aislamiento:** C-03. Las consultas no filtran por ámbito: lo hace RLS.
- **Datos personales:** el correo, solo a la administración, para reconocer la cuenta. Nunca junto al código de activación (C-04).
- **Auditoría:** solo lectura (C-05). Consultar no deja rastro.
- **Entradas hostiles:** C-06 y C-07. El texto viaja como parámetro de SQL.
- **Concurrencia, credenciales, pases, costo:** N/A, solo lee.

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | ¿La búsqueda debe ignorar acentos? | Abierta |
| P-02 | ¿Cada residencial tiene su zona horaria? | Abierta |
| P-03 | La actividad no dice quién la hizo: el registro guarda su id y la administración no tiene nombre ni correo visible. | Abierta |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-12-08 | Primera versión |
