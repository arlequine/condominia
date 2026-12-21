# ADR-0012 · RLS aísla los datos, con un rol de Postgres propio de la aplicación

| Campo | Valor |
|---|---|
| Estado | Aceptado. Enmendado por [ADR-0026](0026-sesion-con-better-auth.md): el usuario y la conexión |
| Fecha | 2026-12-07 |
| Sesión | S7 |

## Contexto
[`specs/rnf-05-aislamiento.md`](../../specs/rnf-05-aislamiento.md) pide que la base impida ver o cambiar datos ajenos aunque el código olvide filtrar. Lo habitual en Supabase es dar permisos al rol `authenticated`. Pero ese rol también se usa desde el navegador con la API pública: con permiso de escritura, una administración podría crear viviendas sin pasar por el dominio, es decir, sin validación ni auditoría.

## Decisión
- La aplicación consulta con un rol propio, `condominia_app`, que obedece a RLS. Los roles de la API de Supabase (`anon`, `authenticated` y `service_role`, el de la llave secreta) no tienen ningún permiso sobre las tablas.
- `asUser(transact, userId)` fija el usuario y el rol al empezar cada transacción, solo hasta que termina.
- Las políticas se apoyan en funciones del esquema `private`, que leen las tablas sin RLS y solo responden sobre el usuario actual.
- El registro público de Supabase está cerrado: se entra por invitación (HU-02).

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Permisos para `authenticated` | Abre una puerta que se salta el dominio |
| Solo las comprobaciones del dominio | Un filtro olvidado filtra datos de otra privada |
| Poner las condiciones directamente en cada política | Una política de `accounts` que lee `accounts` se llama a sí misma sin fin |

## Consecuencias
- El navegador no puede usar `supabase-js` para leer tablas: la interfaz (S8) pasará por el servidor.
- La llave secreta solo sirve para la autenticación (por ejemplo, crear usuarios).
- **Una tabla nueva nace cerrada:** necesita sus permisos y sus políticas.
- **La conexión sigue siendo `postgres`.** Un adaptador creado sin `asUser` se salta RLS. La web solo puede usarlo ([ADR-0013](0013-web-con-nextjs.md)), pero en producción (S14) convendrá un usuario de conexión sin ese poder.
- Las reglas de ámbito están en TypeScript y en SQL. Si cambian, cambian en los dos sitios.

## Cómo se verifica
- `npm run test:db`: los escenarios de la spec. Se comprobó quitando o abriendo cada política: siempre falla alguna prueba.
- `npm run test:integration`: los contratos de los adaptadores corren bajo RLS.
- Los dos corren en cada PR (`.github/workflows/database.yml`).
