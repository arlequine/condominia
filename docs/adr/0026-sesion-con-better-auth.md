# ADR-0026 · better-auth identifica a las personas, y el servidor se conecta sin acceso a sus datos

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 3 |

Enmienda el [ADR-0012](0012-rls-con-rol-propio.md): cambian quién dice el usuario y con qué rol se conecta el servidor. Las políticas son las mismas.

## Contexto
Sin Supabase hacen falta tres cosas: comprobar contraseñas, mantener sesiones y decirle a RLS quién pregunta (antes, `auth.uid()`). Además, el ADR-0012 dejó un pendiente: el servidor se conectaba como `postgres`, y un adaptador sin `asUser` se saltaba RLS.

## Decisión
- **`better-auth` comprueba contraseñas y guarda sesiones** en nuestra base, en el esquema `auth`. Solo se usa desde `src/access/postgres/sessions.ts`, que no conoce Next.js: recibe cabeceras y devuelve cookies. Dice quién es la persona; qué puede hacer lo sigue decidiendo `src/access/access.ts`.
- **El registro está cerrado** (HU-02), y ninguna ruta de better-auth es pública.
- **Los intentos se cuentan en la base:** 30 cada 5 minutos por dirección, como hacía Supabase. Solo cuentan los que pasan por su `handler`; por eso no se usa `auth.api.signInEmail`.
- **RLS lee el usuario de `app.user_id`**, una variable que `asUser` fija al empezar cada transacción y que se olvida al terminar.
- **El servidor se conecta como `condominia_server`**, que no puede leer ninguna tabla de la aplicación. Para eso tiene que convertirse en `condominia_app`, y ese rol no ve nada sin un usuario. A su vez, `condominia_app` no puede leer contraseñas ni sesiones.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Un servicio externo (Auth0, Clerk) | Los datos de los residentes salen de nuestra base, con un costo por usuario |
| Sesiones y contraseñas propias | Es justo el código que no conviene escribir uno mismo |
| Guardar la sesión en la cookie, sin consultar la base | Cerrar sesión no la terminaría de verdad |
| Seguir conectando como el dueño de las tablas | Un `asUser` olvidado devuelve los datos de todos |

## Consecuencias
- **Olvidar `asUser` ahora falla**, en lugar de devolver todo.
- Cerrar sesión la termina en el servidor. Antes, una copia de la cookie valía hasta una hora más.
- Cada página hace una consulta más, para saber de quién es la sesión.
- Una sesión sin usar dura 7 días. Con Supabase no caducaba.
- El límite se fía de `x-forwarded-for`. Detrás de Cloudflare habrá que usar su cabecera (pieza 6).
- Las contraseñas usan scrypt, que gasta bastante CPU: hay que medirlo en Workers (pieza 6).

## Cómo se verifica
- `sessions.integration.test.ts`: contraseñas, cookies, límite, cierre, caducidad, y que un fallo no deja el correo en los registros.
- `database/tests/rls.test.sql`, escenario 10: lo que no pueden hacer `condominia_server` ni `condominia_app`.
- Los E2E se conectan como `condominia_server`.
