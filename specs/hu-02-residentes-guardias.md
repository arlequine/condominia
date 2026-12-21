# Spec · HU-02 · Dar de alta residentes y guardias

| Campo | Valor |
|---|---|
| Versión | 0.1.1 |
| Fecha | 2026-11-24 |
| Historia | [HU-02](../docs/backlog/historias.md) · Ticket T-02 |
| Implementa | RF-01 (parcial: residentes y guardias), RNF-04 (auditoría de las cuentas), RNF-05 (aislamiento y minimización) |
| Estado | Aprobada (nota B, 2026-11-24) · en implementación |
| Código | [`src/accounts/`](../src/accounts/) · verificación: `pnpm run check` |
| Escenarios implementados | 1, 4, 5, 38 |

## 1. Contexto

Sin cuentas no hay quien cree pases (HU-03) ni quien los valide (HU-09). Esta historia da a la administración el control de **quién** entra al sistema: invita a residentes a una vivienda y a guardias a una sección, y los desactiva cuando se van.

Parte del catálogo de [HU-01](hu-01-alta-privada-viviendas.md): residencial → sección → privada → vivienda, y de sus funciones de ámbito (`canManageSection`, `canManageSubdivision`).

**Supuestos de esta versión:**
- S-01. La residencial, la sección, la privada y la vivienda ya existen (HU-01).
- S-02. La administración y sus ámbitos ya existen. Quién crea administraciones y les asigna ámbitos es P-07 y P-08 de HU-01.
- S-03. Enviar el correo nunca falla de forma síncrona: el puerto `InvitationSender` lo encola. La entrega real y sus reintentos son infraestructura (S7 y S14).
- S-04. Activar la cuenta significa canjear el código. Elegir contraseña, iniciar sesión y recuperar el acceso son autenticación (P-04 de HU-01, S7).

**Alcance de esta versión:**
- Invitar a un residente a una vivienda.
- Invitar a un guardia a una sección.
- Activar una cuenta con el código de la invitación.
- Desactivar la cuenta de un residente o de un guardia.
- Dejar un registro de auditoría de cada una.

**Fuera de alcance:**
- Reenviar una invitación o reactivar una cuenta desactivada (P-02, v0.2).
- El nombre de la persona (P-03).
- Iniciar sesión, contraseña y recuperación de acceso (S7).
- Que una cuenta desactivada no pueda operar se **decide** aquí (R-11), pero se **verifica** en la capa de autenticación (S7) y en HU-09 (escenario 2).
- Que el residente solo vea los pases de su vivienda se decide en T-03 y HU-03 (escenario 1, segunda parte).
- La persistencia real y la interfaz (S7 y S8).

## 2. Lenguaje del dominio

El código se escribe en inglés. Esta tabla es la equivalencia oficial: no se usan sinónimos. Los términos de HU-01 (privada, vivienda, sección, ámbito, actor, registro de auditoría) conservan su significado.

| Término | En código | Significado |
|---|---|---|
| Cuenta | `Account` | Acceso de una persona a CondominIA, con un rol, una asignación y un estado. Su id es el `UserId` del actor (HU-01) |
| Asignación | `Assignment` | Dónde actúa la cuenta: una vivienda (residente) o una sección (guardia). Toda cuenta tiene exactamente una |
| Estado de la cuenta | `AccountStatus` | `invited` (invitada), `active` (activa) o `deactivated` (desactivada) |
| Cuenta abierta | — | Cuenta invitada o activa. Las desactivadas no cuentan para los límites (R-07) |
| Invitación | — | Alta de una cuenta en estado `invited`, con su código de activación |
| Código de activación | `ActivationCode` | Secreto de un solo uso que llega por correo y vence (R-08). Solo se guarda su huella (`codeHash`) |
| Correo | `email` | Correo electrónico de la persona, en su forma normalizada (R-05). Es el único dato personal que se pide |
| Activar | `activate` | Canjear el código: la cuenta pasa de `invited` a `active` |
| Desactivar | `deactivate` | Pasar una cuenta a `deactivated`. En esta versión no tiene vuelta atrás |

## 3. Reglas

Origen: **PRD** cuando viene de un RF, RN o RNF; **HU-02** cuando sale de la historia; **Spec** cuando es una decisión propia de esta spec.

| ID | Regla | Origen |
|---|---|---|
| R-01 | Un residente se invita siempre a **una vivienda existente**. La administración necesita un ámbito que cubra la **privada** de esa vivienda (`canManageSubdivision`, HU-01 R-14). | HU-02 · RF-01 |
| R-02 | Un guardia se invita siempre a **una sección existente**. La administración necesita un ámbito que cubra esa **sección** (`canManageSection`). Un ámbito de privada nunca basta. | HU-02 · Spec |
| R-03 | Solo el rol **administración** invita y desactiva cuentas. Activar no requiere rol: lo hace la persona invitada, con su código. | HU-02 |
| R-04 | Una vivienda, una sección o una cuenta fuera del ámbito del actor se trata **igual que si no existiera**: mismo error y mismo mensaje. | RNF-05 |
| R-05 | El correo es obligatorio. Se normaliza en este orden: (1) NFC; (2) se quitan los espacios Unicode de los extremos; (3) minúsculas. Es válido solo si su forma normalizada: (a) tiene de 1 a 254 caracteres, contados en code points como en HU-01 R-04 c; (b) solo contiene caracteres ASCII visibles (U+0021 a U+007E); (c) tiene exactamente una `@`; (d) la parte local tiene de 1 a 64 caracteres; (e) el dominio tiene al menos dos etiquetas separadas por `.`, y cada etiqueta tiene de 1 a 63 caracteres de `a-z`, `0-9` y `-`, sin empezar ni terminar en `-`. | Spec |
| R-06 | Un correo es **único en todo el sistema**, sea cual sea el estado de la cuenta y su privada. Invitar a un correo que ya tiene cuenta siempre da el mismo error, sin decir dónde está esa cuenta. | Spec · RNF-05 |
| R-07 | Una vivienda tiene como máximo **10** residentes con cuenta abierta. Una sección tiene como máximo **50** guardias con cuenta abierta. | Spec |
| R-08 | Cada invitación emite exactamente un código de activación de un solo uso que vence **72 horas** después de la invitación. El código se envía al correo y nunca se guarda en claro: solo su huella. | Spec |
| R-09 | Una cuenta se activa solo si está `invited`, el código coincide con su huella y no ha vencido (vale hasta el instante exacto del vencimiento, inclusive). Al activarse, el código deja de valer. Cualquier fallo (correo sin cuenta, código incorrecto, vencido, ya usado o cuenta desactivada) da **el mismo error**. | Spec |
| R-10 | La administración desactiva la cuenta de un residente o de un guardia de su ámbito (R-01, R-02). Una cuenta invitada también se puede desactivar, y su código deja de valer. Desactivar una cuenta ya desactivada es un error y no cambia nada. | HU-02 |
| R-11 | Una cuenta desactivada nunca ejecuta ninguna operación y siempre ve "Cuenta desactivada". | HU-02 |
| R-12 | Ningún mensaje, valor de retorno ni registro de auditoría contiene el código de activación ni su huella. | Spec |
| R-13 | Invitar, activar y desactivar dejan cada una exactamente un registro de auditoría con quién, qué cuenta y cuándo. El registro identifica la cuenta por su id, no por su correo. Un rechazo no deja registro. | RNF-04 · RNF-05 |
| R-14 | Si dos operaciones chocan (dos invitaciones al mismo correo, o activar y desactivar a la vez), gana una y la otra recibe el error que tendría si hubiera llegado después. La unicidad del correo la garantiza el guardado (en S7, un `UNIQUE`). | Spec |

## 4. Criterios de aceptación

Los escenarios 1 y 2 vienen de HU-02 sin cambios. Del 3 en adelante salen de las reglas.

Salvo que se diga otra cosa: "la administración" tiene ámbito sobre la sección "Norte", donde está la privada "Los Robles", que tiene la vivienda 14. Son las 10:00 del 2026-11-24.

```gherkin
Escenario 1: invitar a un residente
  Dado que existe la vivienda 14
  Cuando la administración invita a un residente a la vivienda 14
  Entonces el residente recibe una invitación para activar su cuenta
  Y, una vez activada, solo ve y gestiona pases de la vivienda 14

Escenario 2: guardia desactivado
  Dado que la administración desactivó al guardia Pedro
  Cuando Pedro intenta validar un pase
  Entonces ve "Cuenta desactivada"
  Y no se registra ninguna entrada

Escenario 3: invitar a un guardia (R-02, R-08)
  Cuando la administración invita a "pedro@correo.mx" como guardia de la sección "Norte"
  Entonces existe una cuenta invitada de guardia asignada a "Norte"
  Y "pedro@correo.mx" recibe un código de activación

Escenario 4: correo ya registrado (R-06)
  Dado que "ana@correo.mx" ya tiene una cuenta
  Cuando la administración invita a "ana@correo.mx" a la vivienda 14
  Entonces ve el error "Ese correo electrónico ya tiene una cuenta"
  Y no se crea ninguna cuenta

Escenario 5: correo duplicado por normalización (R-05, R-06)
  Dado que "ana@correo.mx" ya tiene una cuenta
  Cuando la administración invita a " Ana@Correo.MX " a la vivienda 14
  Entonces ve el error "Ese correo electrónico ya tiene una cuenta"

Escenario 6: correo con cuenta en otra residencial (R-04, R-06)
  Dado que "luis@correo.mx" es residente en otra residencial
  Cuando la administración invita a "luis@correo.mx" a la vivienda 14
  Entonces ve el error "Ese correo electrónico ya tiene una cuenta"
  Y el error no menciona la otra residencial ni su vivienda

Escenario 7: vivienda inexistente (R-01)
  Cuando la administración invita a un residente a una vivienda que no existe
  Entonces ve el error "La vivienda no existe"
  Y no se crea ninguna cuenta

Escenario 8: vivienda de otro ámbito (R-01, R-04)
  Dado que la vivienda 3 está en una privada de la sección "Sur"
  Cuando la administración invita a un residente a la vivienda 3
  Entonces ve el error "La vivienda no existe"
  Y no se crea ninguna cuenta

Escenario 9: sección de otro ámbito (R-02, R-04)
  Cuando la administración invita a un guardia a la sección "Sur"
  Entonces ve el error "La sección no existe"
  Y no se crea ninguna cuenta

Escenario 10: el ámbito de privada no basta para un guardia (R-02)
  Dado que una administración solo tiene ámbito sobre la privada "Los Robles"
  Cuando invita a un guardia a la sección "Norte"
  Entonces ve el error "La sección no existe"

Escenario 11: el ámbito de privada basta para un residente (R-01)
  Dado que una administración solo tiene ámbito sobre la privada "Los Robles"
  Cuando invita a "ana@correo.mx" a la vivienda 14
  Entonces existe una cuenta invitada de residente asignada a la vivienda 14

Escenario 12: rol sin permiso para invitar (R-03)
  Dado que soy residente de la vivienda 14
  Cuando intento invitar a "ana@correo.mx" a la vivienda 14
  Entonces veo el error "No tienes permiso para invitar ni desactivar cuentas"
  Y no se crea ninguna cuenta

Escenario 13: correo vacío (R-05)
  Cuando la administración invita a "   " a la vivienda 14
  Entonces ve el error "Indica un correo electrónico"

Escenario 14: correo sin arroba (R-05 c)
  Cuando la administración invita a "ana.correo.mx" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"

Escenario 15: correo con dos arrobas (R-05 c)
  Cuando la administración invita a "ana@@correo.mx" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"

Escenario 16: correo con caracteres fuera de ASCII (R-05 b)
  Cuando la administración invita a "año@correo.mx" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"

Escenario 17: dominio sin punto (R-05 e)
  Cuando la administración invita a "ana@correo" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"

Escenario 18: espacio dentro del correo (R-05 b)
  Cuando la administración invita a "ana maria@correo.mx" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"

Escenario 19: correo en el límite (R-05 a, d)
  Cuando la administración invita a un correo de 254 caracteres con una parte local de 64
  Entonces existe una cuenta invitada con ese correo

Escenario 20: correo demasiado largo (R-05 a)
  Cuando la administración invita a un correo de 255 caracteres
  Entonces ve el error "El correo electrónico admite como máximo 254 caracteres"
  Y no se crea ninguna cuenta

Escenario 21: parte local demasiado larga (R-05 d)
  Cuando la administración invita a un correo con una parte local de 65 caracteres
  Entonces ve el error "El correo electrónico no es válido"

Escenario 22: vivienda con el máximo de residentes (R-07)
  Dado que la vivienda 14 tiene 10 residentes con cuenta abierta
  Cuando la administración invita a otro residente a la vivienda 14
  Entonces ve el error "La vivienda ya tiene el máximo de 10 residentes"
  Y no se crea ninguna cuenta

Escenario 23: una cuenta desactivada libera su lugar (R-07)
  Dado que la vivienda 14 tiene 10 residentes y uno de ellos está desactivado
  Cuando la administración invita a otro residente a la vivienda 14
  Entonces existe una cuenta invitada nueva en la vivienda 14

Escenario 24: sección con el máximo de guardias (R-07)
  Dado que la sección "Norte" tiene 50 guardias con cuenta abierta
  Cuando la administración invita a otro guardia a "Norte"
  Entonces ve el error "La sección ya tiene el máximo de 50 guardias"

Escenario 25: la invitación deja rastro sin el código (R-12, R-13)
  Cuando la administración invita a "ana@correo.mx" a la vivienda 14
  Entonces queda un registro con la administración, la cuenta nueva, la vivienda 14 y las 10:00 del 2026-11-24
  Y ni el registro ni la respuesta contienen el código ni su huella

Escenario 26: activar la cuenta (R-08, R-09)
  Dado que "ana@correo.mx" fue invitada a las 10:00 del 2026-11-24
  Cuando activa su cuenta con el código que recibió
  Entonces su cuenta está activa

Escenario 27: código incorrecto (R-09)
  Dado que "ana@correo.mx" fue invitada
  Cuando intenta activar su cuenta con un código distinto
  Entonces ve el error "El código de activación no es válido o ya venció"
  Y su cuenta sigue invitada

Escenario 28: código en el límite de su vigencia (R-08, R-09)
  Dado que "ana@correo.mx" fue invitada a las 10:00 del 2026-11-24
  Cuando activa su cuenta a las 10:00 del 2026-11-27
  Entonces su cuenta está activa

Escenario 29: código vencido (R-08, R-09)
  Dado que "ana@correo.mx" fue invitada a las 10:00 del 2026-11-24
  Cuando intenta activar su cuenta a las 10:01 del 2026-11-27
  Entonces ve el error "El código de activación no es válido o ya venció"
  Y su cuenta sigue invitada

Escenario 30: código ya usado (R-09)
  Dado que "ana@correo.mx" ya activó su cuenta
  Cuando intenta activarla otra vez con el mismo código
  Entonces ve el error "El código de activación no es válido o ya venció"

Escenario 31: correo sin cuenta (R-09)
  Cuando alguien intenta activar una cuenta para "nadie@correo.mx" con cualquier código
  Entonces ve el error "El código de activación no es válido o ya venció"

Escenario 32: activar deja rastro (R-13)
  Cuando "ana@correo.mx" activa su cuenta a las 11:00 del 2026-11-24
  Entonces queda un registro de la activación de esa cuenta, hecha por ella misma a las 11:00 del 2026-11-24

Escenario 33: desactivar a un guardia (R-10, R-13)
  Dado que Pedro es guardia activo de la sección "Norte"
  Cuando la administración desactiva la cuenta de Pedro
  Entonces la cuenta de Pedro está desactivada
  Y queda un registro de la desactivación con la administración y la hora

Escenario 34: desactivar una invitación pendiente (R-09, R-10)
  Dado que "ana@correo.mx" fue invitada y todavía no activa su cuenta
  Cuando la administración desactiva esa cuenta
  Y Ana intenta activarla con su código
  Entonces Ana ve el error "El código de activación no es válido o ya venció"
  Y la cuenta sigue desactivada

Escenario 35: desactivar una cuenta ya desactivada (R-10)
  Dado que la cuenta de Pedro ya está desactivada
  Cuando la administración la desactiva otra vez
  Entonces ve el error "La cuenta ya está desactivada"
  Y no se agrega ningún registro

Escenario 36: desactivar una cuenta de otro ámbito (R-04, R-10)
  Dado que Luis es residente de una vivienda de la sección "Sur"
  Cuando la administración intenta desactivar la cuenta de Luis
  Entonces ve el error "La cuenta no existe"
  Y la cuenta de Luis sigue como estaba

Escenario 37: rol sin permiso para desactivar (R-03)
  Dado que soy guardia de la sección "Norte"
  Cuando intento desactivar la cuenta de otro guardia de "Norte"
  Entonces veo el error "No tienes permiso para invitar ni desactivar cuentas"

Escenario 38: invitación simultánea al mismo correo (R-06, R-14)
  Cuando dos administraciones invitan a "ana@correo.mx" al mismo tiempo
  Entonces existe exactamente una cuenta con "ana@correo.mx"
  Y la otra administración ve el error "Ese correo electrónico ya tiene una cuenta"

Escenario 39: activar y desactivar a la vez (R-14)
  Dado que "ana@correo.mx" fue invitada
  Cuando la administración desactiva su cuenta mientras Ana la activa
  Y la desactivación se guarda primero
  Entonces Ana ve el error "El código de activación no es válido o ya venció"
  Y la cuenta queda desactivada

Escenario 40: etiqueta de dominio que empieza por guion (R-05 e)
  Cuando la administración invita a "ana@-correo.mx" a la vivienda 14
  Entonces ve el error "El correo electrónico no es válido"
```

**Verificación del escenario 1 en esta versión:** se comprueba la primera parte: hay una cuenta invitada de residente asignada a la vivienda 14 y `InvitationSender` recibió un código para su correo. La segunda parte ("solo ve y gestiona pases de la vivienda 14") se verifica en T-03 y HU-03.

**Verificación del escenario 2 en esta versión:** se verifica con HU-09 (validar un pase), que todavía no tiene spec. Aquí solo queda decidida la regla R-11.

**Precisión de los tests:** todo escenario de rechazo comprueba que no cambió nada, aunque no lo diga: ni cuentas nuevas, ni cambios de estado, ni registros de auditoría (R-13).

**Verificación de la concurrencia (escenarios 38 y 39):** igual que en HU-01, con un repositorio falso cuya consulta previa no ve la otra operación y cuyo guardado devuelve el conflicto. La garantía real se prueba en S7.

## 5. Contrato de datos e interfaz

### 5.1 Tipos

```ts
type AccountStatus = "invited" | "active" | "deactivated";

type Assignment =
  | { role: "resident"; unitId: UnitId }
  | { role: "guard"; sectionId: SectionId };

interface Account {
  id: UserId;                    // una cuenta es el usuario: su id es el `Actor.id` de HU-01
  email: string;                 // forma normalizada (R-05)
  assignment: Assignment;
  status: AccountStatus;
  activation: { codeHash: string; expiresAt: Date } | null; // null cuando ya no vale (R-09, R-10)
}

/** Dónde está una vivienda (amplía §5.2 de HU-01). */
interface UnitLocation {
  unitId: UnitId;
  subdivisionId: SubdivisionId;
  sectionId: SectionId;
  residentialId: ResidentialId;
}

type AccountAuditEntry =
  | { id: AuditEntryId; actorId: UserId; occurredAt: Date; action: "ACCOUNT_INVITED"; accountId: UserId; assignment: Assignment }
  | { id: AuditEntryId; actorId: UserId; occurredAt: Date; action: "ACCOUNT_ACTIVATED"; accountId: UserId }
  | { id: AuditEntryId; actorId: UserId; occurredAt: Date; action: "ACCOUNT_DEACTIVATED"; accountId: UserId };
```

En `ACCOUNT_ACTIVATED`, `actorId` es el id de la propia cuenta (R-13). El id de una cuenta es el `UserId` con el que, una vez autenticada (S7), llega como `Actor`. El `Actor` de HU-01 no cambia.

### 5.2 Operaciones

```ts
interface InviteResidentCommand { actor: Actor; unitId: UnitId; email: string; }
interface InviteGuardCommand    { actor: Actor; sectionId: SectionId; email: string; }
interface ActivateAccountCommand   { email: string; code: string; }
interface DeactivateAccountCommand { actor: Actor; accountId: UserId; }

/** Lo que devuelve una invitación correcta. Nunca incluye el código (R-12). */
interface AccountInvited { accountId: UserId; email: string; assignment: Assignment; expiresAt: Date; }

function inviteResident(cmd: InviteResidentCommand, deps: AccountDeps): Promise<Result<AccountInvited, InviteError>>;
function inviteGuard(cmd: InviteGuardCommand, deps: AccountDeps): Promise<Result<AccountInvited, InviteError>>;
function activateAccount(cmd: ActivateAccountCommand, deps: AccountDeps): Promise<Result<{ accountId: UserId }, ActivateError>>;
function deactivateAccount(cmd: DeactivateAccountCommand, deps: AccountDeps): Promise<Result<{ accountId: UserId }, DeactivateError>>;

/** R-05: NFC, sin espacios Unicode en los extremos, minúsculas. Pura. */
function normalizeEmail(raw: string): string;
```

### 5.3 Errores y mensajes

Cada error es `{ type: <código>; message: <texto> }`.

| Código | Operación | Mensaje |
|---|---|---|
| `FORBIDDEN` | invitar, desactivar | "No tienes permiso para invitar ni desactivar cuentas" |
| `EMPTY_EMAIL` | invitar | "Indica un correo electrónico" |
| `EMAIL_TOO_LONG` | invitar | "El correo electrónico admite como máximo 254 caracteres" |
| `INVALID_EMAIL` | invitar | "El correo electrónico no es válido" |
| `UNIT_NOT_FOUND` | invitar residente | "La vivienda no existe" |
| `SECTION_NOT_FOUND` | invitar guardia | "La sección no existe" |
| `UNIT_FULL` | invitar residente | "La vivienda ya tiene el máximo de 10 residentes" |
| `SECTION_FULL` | invitar guardia | "La sección ya tiene el máximo de 50 guardias" |
| `EMAIL_TAKEN` | invitar | "Ese correo electrónico ya tiene una cuenta" |
| `INVALID_CODE` | activar | "El código de activación no es válido o ya venció" |
| `ACCOUNT_NOT_FOUND` | desactivar | "La cuenta no existe" |
| `ALREADY_DEACTIVATED` | desactivar | "La cuenta ya está desactivada" |
| `ACCOUNT_DEACTIVATED` | cualquier operación de una cuenta desactivada (R-11, S7) | "Cuenta desactivada" |

### 5.4 Puertos

```ts
interface AccountRepository {
  findUnit(id: UnitId): Promise<UnitLocation | null>;
  findSection(id: SectionId): Promise<SectionLocation | null>;
  findById(id: UserId): Promise<Account | null>;
  findByEmail(normalizedEmail: string): Promise<Account | null>;
  /** Cuentas abiertas (invited o active) asignadas ahí (R-07). */
  countOpenResidents(unitId: UnitId): Promise<number>;
  countOpenGuards(sectionId: SectionId): Promise<number>;
  /** Atómico con su registro (R-13). Si el correo ya existe (R-06, R-14), devuelve el conflicto y no guarda nada. */
  create(account: Account, audit: AccountAuditEntry): Promise<Result<void, { conflict: true }>>;
  /** Atómico con su registro. Solo guarda si la cuenta sigue en `expected`; si no, devuelve `stale` y no guarda nada (R-14). */
  update(account: Account, expected: AccountStatus, audit: AccountAuditEntry): Promise<Result<void, { stale: true }>>;
}

interface ActivationCodes {
  /** Un código nuevo, aleatorio, y su huella. */
  issue(): { code: string; codeHash: string };
  matches(code: string, codeHash: string): boolean;
}

/** Encola el correo con el código (S-03). */
interface InvitationSender { send(email: string, code: string): Promise<void>; }

interface AccountDeps {
  repo: AccountRepository;
  codes: ActivationCodes;
  sender: InvitationSender;
  ids: { newAccountId(): UserId; newAuditEntryId(): AuditEntryId };
  clock: Clock;
}
```

### 5.5 Orden de validación

**Invitar (residente o guardia):**
1. `FORBIDDEN` si el rol no es `admin`, sin consultar nada.
2. Sobre el correo normalizado y sin consultar nada: `EMPTY_EMAIL`, `EMAIL_TOO_LONG` y `INVALID_EMAIL`, en ese orden. La longitud va antes que el formato para no evaluar el formato de una entrada enorme.
3. `UNIT_NOT_FOUND` (o `SECTION_NOT_FOUND`) si no existe **o** si el ámbito no la cubre (R-04).
4. `UNIT_FULL` (o `SECTION_FULL`).
5. `EMAIL_TAKEN` si `findByEmail` encuentra una cuenta.
6. `issue`, `create` con la huella y `expiresAt = now + 72 h`. Si hay `conflict`, `EMAIL_TAKEN` (R-14).
7. `send` con el código, solo después de guardar.

**Activar:**
1. `findByEmail` con el correo normalizado. Si no hay cuenta, si no está `invited`, si `activation` es `null`, si `now > expiresAt` o si el código no coincide: `INVALID_CODE`.
2. `update` a `active` con `activation: null` y `expected: "invited"`. Si es `stale`: `INVALID_CODE`.

**Desactivar:**
1. `FORBIDDEN` si el rol no es `admin`.
2. `ACCOUNT_NOT_FOUND` si la cuenta no existe o si el ámbito no cubre su asignación: la privada de su vivienda (residente) o su sección (guardia).
3. `ALREADY_DEACTIVATED` si ya está desactivada.
4. `update` a `deactivated` con `activation: null` y `expected` igual al estado leído. Si es `stale`, se vuelve a leer: si quedó desactivada, `ALREADY_DEACTIVATED`; si no, se reintenta una vez.

## 6. Seguridad y privacidad

- **Autorización:** invitar y desactivar, solo la administración y dentro de su ámbito (R-01 a R-03). Activar, solo quien tiene el código (R-09). Cuentas desactivadas: R-11.
- **Aislamiento:** toda vivienda, sección o cuenta fuera de ámbito responde como inexistente (R-04). `EMAIL_TAKEN` revela que un correo tiene cuenta en algún lugar de CondominIA, pero nunca dónde (R-06, P-01).
- **Datos personales:** solo el correo, que hace falta para enviar la invitación. El nombre queda fuera (P-03). Los registros de auditoría guardan el id de la cuenta, no el correo (R-13).
- **Credenciales:** el código es de un solo uso, vence en 72 h y solo se guarda su huella (R-08). Nunca aparece en mensajes, respuestas ni registros de auditoría (R-12). El error de activación es el mismo para cualquier fallo, para no revelar qué correos tienen cuenta (R-09).
- **Auditoría:** invitar, activar y desactivar dejan registro; un rechazo no (R-13). Ninguna operación borra registros.
- **Límites de entrada:** correo de hasta 254 caracteres (R-05); hasta 10 residentes por vivienda y 50 guardias por sección (R-07).
- **Abuso:** probar códigos sin límite es posible en esta versión, y una administración puede enviar invitaciones a cualquier correo. Los límites de intentos y de envíos quedan en P-04 (S13). El código vive en claro en la cola de envío hasta que sale (P-08).

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | `EMAIL_TAKEN` deja saber a una administración que un correo ya tiene cuenta en otra privada, aunque no dónde. Se acepta en esta versión porque la alternativa (aceptar en silencio) deja a la administración sin saber por qué la persona no recibe la invitación. | Resuelta (v0.1), revisar en S13 |
| P-02 | Reenviar una invitación (código nuevo que anula el anterior) y reactivar una cuenta desactivada. | Planificada (v0.2) |
| P-03 | ¿Se pide el nombre de la persona? Lo necesitaría la caseta para mostrar quién validó (HU-09) y la administración para reconocer a quién desactiva. | Abierta |
| P-04 | Límite de intentos de activación por cuenta y por tiempo (fuerza bruta del código) y de invitaciones por administración (envío masivo de correos). Se une a P-06 de HU-01. | Abierta (S13) |
| P-05 | Los límites de R-07 se comprueban con una consulta previa: dos invitaciones simultáneas pueden pasar de 10. ¿Se garantizan en la base de datos (S7) o se acepta el desborde? | Abierta (S7) |
| P-06 | El PRD no define los estados de una cuenta, la invitación por correo ni la asignación del guardia a una sección. Hay que reflejarlos en RF-01 y en §3 (usuarios). Se une a P-04, P-07 y P-08 de HU-01. | Cambio pendiente del PRD |
| P-07 | HU-01 define "vivienda disponible" como vivienda sin residentes asignados. Con esta spec, ¿cuenta una invitación pendiente como asignada? | Abierta |
| P-08 | `InvitationSender` encola el correo con el código en claro hasta que se envía (S-03). ¿Cuánto vive ese mensaje en la cola y quién puede leerlo? | Abierta (S13) |
| P-09 | Seguridad de `ActivationCodes`: entropía mínima del código, algoritmo de la huella y comparación en tiempo constante en `matches`. Lo fija el adaptador real. | Abierta (S13) |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1.1 | 2026-11-24 | Hallazgo F13 de la revisión adversarial: R-05 a cuenta en code points, y P-09 (entropía, huella y comparación en tiempo constante). Implementados los escenarios 1, 4, 5 y 38 |
| 0.1 | 2026-11-24 | Primera versión. Decisiones del estudiante: alcance de invitar, activar y desactivar; el correo como único dato de contacto; el guardia asignado a una sección; varios residentes por vivienda y cada cuenta en una sola vivienda |
| 0.1 | 2026-11-24 | `revisar-spec`: el id de la cuenta pasa a ser `UserId` (antes `AccountId` no encajaba con `actorId`); "bitácora" se reserva para la de caseta; se añade la precisión de los tests de rechazo, el escenario 40 (R-05 e) y P-08 (código en claro en la cola). Nota B. El estudiante aprueba la spec y acepta los supuestos S-03 y S-04 y la verificación diferida de los escenarios 1 (2.ª parte) y 2 |
