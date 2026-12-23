# Spec · Acceso · Iniciar sesión

| Campo | Valor |
|---|---|
| Versión | 0.3 |
| Fecha | 2026-12-22 |
| Historia | Transversal. Resuelve en parte P-04 de [HU-01](hu-01-alta-privada-viviendas.md) |
| Implementa | HU-02 R-11 (una cuenta desactivada no opera); S-01 de [RNF-05](rnf-05-aislamiento.md) (saber quién hace cada operación) |
| Estado | Alcance aprobado por el estudiante (2026-12-07). `revisar-spec`: nota B |
| Código | `src/access/`, `src/api/` y `src/client/` · verificación: `pnpm run check`, `pnpm run test:integration` y, desde la S8, Playwright |

## 1. Contexto

HU-01 y HU-02 suponen que el actor llega autenticado y activo. Esta spec dice cómo llega.

**Supuestos:** la persona ya tiene contraseña. Cómo la elige es parte de activar la cuenta (HU-02), sin implementar.

**Alcance:** iniciar y cerrar sesión; decidir, en cada petición, si la persona tiene acceso y con qué rol.

**Fuera de alcance:** elegir o recuperar la contraseña, activar la cuenta, doble factor, y el diseño de las pantallas (S8).

## 2. Lenguaje del dominio

| Término | En código | Significado |
|---|---|---|
| Sesión | — | Prueba de que la persona demostró quién es. No dice qué puede hacer |
| Acceso | `Access` | Lo que esa persona puede hacer ahora: `granted` (con su actor), `deactivated` o `none` |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| L-01 | Se inicia sesión con correo y contraseña. El correo se normaliza como en HU-02 R-05. Si falta alguno, se rechaza sin comprobar nada más. | Spec |
| L-02 | Un correo sin cuenta y una contraseña incorrecta dan siempre el mismo error: nunca se revela qué correos existen. | RNF-05 |
| L-03 | El acceso se decide **en cada petición**, no al iniciar sesión: una cuenta desactivada lo pierde aunque su sesión siga abierta. | HU-02 R-11 |
| L-04 | Una cuenta activa da su rol. Sin cuenta, tener algún ámbito da el rol de administración. Una cuenta desactivada nunca tiene acceso, aunque tenga ámbitos. Cualquier otro caso tampoco. | HU-01 R-14 · HU-02 R-11 |
| L-05 | Sin sesión, toda página lleva a la de iniciar sesión. | Spec |
| L-06 | Cerrar sesión la termina y lleva a la página de iniciar sesión. | Spec |

## 4. Criterios de aceptación

```gherkin
Escenario 1: correo y contraseña correctos (L-01)
  Cuando una persona escribe " ANA@valle-real.example " y su contraseña
  Entonces inicia sesión como "ana@valle-real.example"

Escenario 2: faltan datos (L-01)
  Cuando una persona deja vacío el correo o la contraseña
  Entonces ve "Indica tu correo y tu contraseña"
  Y no se comprueba nada más

Escenario 3: correo o contraseña incorrectos (L-02)
  Cuando el correo no tiene cuenta o la contraseña no es la suya
  Entonces ve "El correo o la contraseña no son correctos"

Escenario 4: el servicio no responde (L-01)
  Cuando no se puede comprobar la contraseña
  Entonces ve "No se pudo iniciar sesión. Inténtalo de nuevo en unos minutos"

Escenario 5: el rol sale de la cuenta o de los ámbitos (L-04)
  Dado una residente activa, un guardia activo y una administración
  Entonces cada persona accede con su rol, y solo la administración tiene ámbitos

Escenario 6: cuenta desactivada (L-03, L-04)
  Dado una persona con la sesión abierta
  Cuando se desactiva su cuenta y abre cualquier página
  Entonces solo ve "Cuenta desactivada" y la opción de cerrar sesión

Escenario 7: sesión sin acceso (L-04)
  Dado una persona sin cuenta ni ámbitos, o con la cuenta solo invitada
  Cuando abre cualquier página
  Entonces solo ve "Tu cuenta no tiene acceso a CondominIA" y la opción de cerrar sesión

Escenario 8: sin sesión (L-05)
  Cuando una persona sin sesión abre la página principal
  Entonces llega a la de iniciar sesión

Escenario 9: cerrar sesión (L-06)
  Cuando una persona cierra sesión y vuelve a la página principal
  Entonces llega a la de iniciar sesión
```

## 5. Contrato de datos e interfaz

```ts
type Access = { kind: "granted"; actor: Actor } | { kind: "deactivated" } | { kind: "none" };

/** Lo que la base sabe de la persona. */
interface Profile { account: { role: "resident" | "guard"; status: AccountStatus } | null; scopes: AdminScope[]; }

function accessOf(userId: UserId, profile: Profile): Access; // pura
function logIn(credentials: { email: string; password: string }, authenticate: Authenticate): Promise<Result<void, { message: string }>>;

type Authenticate = (email: string, password: string) => Promise<"accepted" | "rejected" | "unavailable">;
```

## 6. Seguridad y privacidad

- **Autorización:** la sesión dice quién es la persona; el acceso (L-04) y RNF-05 dicen qué puede hacer.
- **Credenciales:** la contraseña la comprueba better-auth. En la base solo está su hash, que ninguna consulta en nombre de un usuario puede leer, y nunca se registra. La sesión va en una cookie que el código del navegador no puede leer (`httpOnly`).
- **Secreto de las sesiones:** la API no responde a nada si `BETTER_AUTH_SECRET` es el valor público de `.dev.vars.example` y la dirección de la aplicación (`BETTER_AUTH_URL`) no es la del propio equipo. El motivo va al registro, no a la respuesta.
- **Navegador:** solo carga y envía datos a la propia aplicación, y ninguna otra web puede mostrarla en un marco. Lo declaran `public/_headers`, para la web, y `src/api/api.ts`, para la API.
- **Aislamiento:** L-02. Una persona desactivada solo ve el estado de su propia cuenta.
- **Abuso:** 30 intentos cada 5 minutos por dirección. Al pasarse se ve el mensaje del escenario 4. Ajustarlo es P-01.
- **Auditoría:** iniciar sesión no deja registro (P-02).

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | Límite de intentos de inicio de sesión, junto a P-04 de HU-02. | Abierta (S13) |
| P-02 | ¿Se registran los inicios de sesión? | Abierta (S13) |
| P-03 | Ninguna historia del PRD pide iniciar sesión, elegir contraseña ni recuperarla. | Cambio pendiente del PRD |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.3 | 2026-12-22 | §6: el secreto público no sirve en un despliegue, y las cabeceras de seguridad (SEC-03 y WEB-01 a WEB-03 del [reporte de seguridad](../docs/security/reporte.md)). Ninguna regla ni escenario cambia |
| 0.2 | 2026-12-21 | §6: better-auth en lugar de Supabase ([ADR-0026](../docs/adr/0026-sesion-con-better-auth.md)). Ninguna regla ni escenario cambia |
| 0.1 | 2026-12-07 | Primera versión |
