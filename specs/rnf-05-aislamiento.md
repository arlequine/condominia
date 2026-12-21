# Spec · RNF-05 · Aislamiento de los datos entre usuarios

| Campo | Valor |
|---|---|
| Versión | 0.6 |
| Fecha | 2026-12-21 |
| Historia | Transversal: afecta a [HU-01](hu-01-alta-privada-viviendas.md), [HU-02](hu-02-residentes-guardias.md) y a toda historia que guarde datos · Tickets T-01 y T-02 |
| Implementa | RNF-05 (parcial: aislamiento del catálogo y las cuentas), RNF-04 (parcial: auditoría de solo escritura) |
| Estado | Aprobada por el estudiante (2026-12-07) |
| Código | `database/migrations/0002_security.sql` · verificación: `pnpm run test:db` ([`rls.test.sql`](../database/tests/rls.test.sql), un bloque por escenario) |

## 1. Contexto

HU-01 y HU-02 deciden qué **operaciones** puede hacer cada rol. No dicen qué **datos** lee cada persona, ni qué pasa si una consulta olvida filtrar. Esta spec lo fija y encarga a la base de datos que lo haga cumplir.

**Supuestos:**
- S-01. La aplicación sabe qué usuario hace cada operación y se lo dice a la base. Cómo inicia sesión es P-04 de HU-01.
- S-02. Una persona tiene un solo rol.

**Alcance:** lectura y escritura de residenciales, secciones, privadas, viviendas, cuentas, ámbitos y registros de auditoría. A ello se suman los reglamentos, según [HU-12](hu-12-reglamento.md) R-02 y R-07: cada persona ve los de las privadas que ve, y la administración los cambia en las que gestiona. Un artículo retirado no se borra; sus fragmentos sí, porque se derivan de él: es la única excepción a A-05.

**Fuera de alcance:** pases, entradas e incidencias (los fijará cada historia), el aviso de privacidad y la retención de datos (S13).

## 2. Lenguaje del dominio

Los términos son los de HU-01 y HU-02. **Ver** una fila es que una consulta la devuelva, con filtros o sin ellos.

| Término | En código | Significado |
|---|---|---|
| Rol de la aplicación | `condominia_app` | Rol de Postgres con el que la aplicación consulta en nombre de un usuario |
| Rol del servidor | `condominia_server` | Rol con el que el servidor se conecta, antes de actuar en nombre de nadie |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| A-01 | Una persona sin sesión, sin cuenta ni ámbitos, o con su cuenta invitada o desactivada, nunca ve ni cambia ninguna fila. Solo puede saber el estado de su propia cuenta, para poder decirle "Cuenta desactivada". | RNF-05 · HU-02 R-11 |
| A-02 | Una administración ve exactamente lo que cubren sus ámbitos: secciones, privadas, viviendas, cuentas y registros de auditoría. También ve sus propios ámbitos y la sección y la residencial en las que están. Las cuentas de guardias solo las ve quien cubre su sección (HU-02 R-02). | RNF-05 · HU-01 R-14 |
| A-03 | Un residente activo ve exactamente su cuenta, su vivienda y la privada, la sección y la residencial en las que está. | RNF-05 · Spec |
| A-04 | Un guardia activo ve exactamente su cuenta, su sección, la residencial en la que está y las privadas y viviendas de su sección. | RNF-05 · Spec |
| A-05 | Solo la administración escribe, y solo dentro de su ámbito: crea privadas, viviendas y cuentas, y cambia cuentas. Nunca borra, salvo los fragmentos de un reglamento (HU-12 R-16 y R-18). | HU-01 R-14 · HU-02 R-01 a R-03 |
| A-06 | Un registro de auditoría siempre nombra como actor al usuario que hace la operación, y nunca se edita ni se borra. | RNF-04 |
| A-07 | Solo el servidor llega a la base, y su conexión no da acceso a ninguna tabla de la aplicación: tiene que actuar en nombre de un usuario. Y en nombre de un usuario nunca se leen contraseñas ni sesiones. | Spec |

## 4. Criterios de aceptación

Datos de todos los escenarios: en la residencial Uno, la sección Norte tiene las privadas Robles y Lomas, y la sección Sur tiene Sauces. En la residencial Dos, la sección Este tiene Cedros.

```gherkin
Escenario 1: quien no tiene acceso no ve nada (A-01)
  Dado una persona sin sesión, otra sin cuenta, una cuenta invitada y una desactivada
  Cuando consultan cualquier tabla
  Entonces no reciben ninguna fila

Escenario 2: la administración de una residencial no ve otra (A-02)
  Dado la administración de la residencial Uno
  Cuando consulta el catálogo, las cuentas y la auditoría
  Entonces recibe todo lo de Uno y nada de Dos

Escenario 3: un ámbito menor ve menos (A-02)
  Dado una administración de la sección Norte y otra de la privada Robles
  Cuando consultan el catálogo y las cuentas
  Entonces la de Norte no recibe nada de Sauces
  Y la de Robles no recibe nada de Lomas ni las cuentas de los guardias

Escenario 4: un residente solo ve lo suyo (A-03)
  Dado una residente activa de Robles
  Cuando consulta cualquier tabla
  Entonces recibe su cuenta, su vivienda y dónde está
  Y no recibe otras viviendas de Robles, ni cuentas de vecinos, ni la auditoría

Escenario 5: un guardia solo ve su sección (A-04)
  Dado un guardia activo de Norte
  Cuando consulta cualquier tabla
  Entonces recibe su cuenta y las privadas y viviendas de Norte
  Y no recibe las de Sur, ni cuentas de residentes, ni la auditoría

Escenario 6: la administración escribe dentro de su ámbito y no fuera (A-05)
  Dado la administración de la sección Norte
  Cuando crea una privada, una vivienda o una cuenta en Norte, o desactiva una cuenta de Norte
  Entonces se guarda
  Cuando intenta lo mismo en Sur o en Dos
  Entonces no se guarda ni cambia nada

Escenario 7: una cuenta no se puede mover fuera del ámbito (A-05)
  Dado la administración de la sección Norte
  Cuando intenta reasignar una cuenta de Norte a una vivienda de Sur
  Entonces no cambia nada

Escenario 8: residentes y guardias no escriben (A-05)
  Dado una residente activa y un guardia activo
  Cuando intentan crear una vivienda, cambiar su propia cuenta o darse un ámbito
  Entonces no se guarda ni cambia nada

Escenario 9: la auditoría no se falsifica (A-06)
  Dado la administración de la sección Norte
  Cuando intenta registrar una operación a nombre de otra persona, o fuera de su ámbito, o editar o borrar un registro
  Entonces no se guarda ni cambia nada

Escenario 10: nadie entra por fuera de la aplicación (A-07)
  Dado el servidor, conectado con su rol
  Cuando consulta cualquier tabla de la aplicación sin actuar en nombre de un usuario
  Entonces no tiene permiso
  Cuando una administración consulta las contraseñas o las sesiones
  Entonces no tiene permiso
```

## 5. Contrato de datos e interfaz

La aplicación abre una transacción, fija el usuario y el rol `condominia_app`, y consulta. Una lectura fuera de lo permitido devuelve cero filas, igual que si no existieran (HU-01 R-15). Una escritura fuera de lo permitido falla o no afecta a ninguna fila. Los mensajes al usuario son los de HU-01 y HU-02: el dominio sigue comprobando los permisos antes.

## 6. Seguridad y privacidad

- **Autorización y aislamiento:** es el objeto de esta spec. Es una segunda barrera: no sustituye a las comprobaciones del dominio.
- **Datos personales:** el correo de una cuenta solo lo ven su dueño y su administración (A-02 a A-04).
- **Credenciales:** la huella del código de activación queda al alcance del servidor cuando consulta como administración (P-02).
- **Auditoría:** A-06.
- **Límites de entrada, pases y caseta, abuso e inyección de prompt:** N/A, no añade operaciones.

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | Activar una cuenta (HU-02 R-09) lo hace alguien sin sesión, que por A-01 no puede leer ni cambiar nada. Hará falta una vía propia al implementar esos escenarios. | Abierta |
| P-02 | ¿Debe la base impedir también que la administración lea la huella del código? El dominio nunca la devuelve (HU-02 R-12). | Abierta (S13) |
| P-03 | El PRD no dice qué datos lee cada rol (A-02 a A-04). | Cambio pendiente del PRD |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.6 | 2026-12-21 | A-07 y el escenario 10: ya no hay API de Supabase que cerrar; lo que se cierra es la conexión del servidor ([ADR-0026](../docs/adr/0026-sesion-con-better-auth.md)) |
| 0.5 | 2026-12-08 | Varios reglamentos por privada; A-05 admite borrar los fragmentos de un artículo editado o retirado |
| 0.4 | 2026-12-08 | El alcance remite a HU-12 para el reglamento |
| 0.3 | 2026-12-07 | A-01: cada persona puede saber el estado de su propia cuenta ([acceso](acceso.md), L-03) |
| 0.2 | 2026-12-07 | A-07 y el escenario 10 incluyen la llave secreta (`service_role`), hallado al inspeccionar el esquema |
| 0.1 | 2026-12-07 | Primera versión. El estudiante aprobó los permisos por rol. `revisar-spec`: nota B, con los huecos en P-01 a P-03 |
