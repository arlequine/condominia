# ADR-0022 · La web y su API corren en un solo Worker de Cloudflare

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 6 |

Completa el [ADR-0031](0031-web-con-vue.md): sustituye al servidor de Node que allí era provisional.

## Contexto
El stack objetivo publica todo en Cloudflare. Esta pieza lo hace **en local**; publicar, con Neon y Hyperdrive, es la pieza 7. Un Worker no es Node: no tiene procesos ni disco, y no puede usar en una petición la conexión que abrió otra. Conviene descubrir lo que eso rompe antes de publicar.

## Decisión
- **Un Worker** (`wrangler.jsonc`, `src/server/worker.ts`) responde en `/v1`. Los archivos de la web los sirve la plataforma, sin pasar por él.
- **`@cloudflare/vite-plugin`** hace que `pnpm run dev`, `build` y `start` usen workerd, el mismo motor que Cloudflare. Se quita `@hono/node-server`.
- **Servicios nuevos en cada petición** (`src/server/services.ts`), también el pool de conexiones. La plataforma las cierra al terminar.
- **Variables:** en local, `.dev.vars` (ejemplo en `.dev.vars.example`). Los E2E usan `.dev.vars.e2e`, que está en git porque no tiene secretos.
- **La dirección de quien llama** sale de `cf-connecting-ip`, que Cloudflare reescribe. De ella depende el límite de inicio de sesión.
- **Un solo Vite,** el de Vite+, con un `override` en `pnpm-workspace.yaml`. Con dos, el Worker compila pero no arranca.
- **La línea 1 del plugin, con `wrangler`.** La 2 cambia `wrangler.jsonc` por `cloudflare.config.ts` y `wrangler` por `cf`, cuya versión 1.0 salió el 2026-12-08.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Seguir con Node en local y usar el Worker solo al publicar | Los fallos aparecerían publicados: tres de los que se corrigieron aquí no ocurren en Node |
| El plugin 2 con `cf` | Demasiado reciente. Pasar después es traducir un archivo corto: `cf migrate` |
| Un Worker para la web y otro para la API | Dos despliegues que coordinar, y permisos entre orígenes |

## Consecuencias
- **Muchas peticiones a la vez agotan la base.** 60 simultáneas superaron las 100 conexiones de PostgreSQL y algunas dieron 503. Antes las compartía un pool. Lo resuelve Hyperdrive, en la pieza 7: **no se debe publicar sin él**.
- Comprobar una contraseña consume decenas de milisegundos de CPU, y el plan gratuito da 10 por petición: hará falta el de pago.
- El Worker pesa unos 1,8 MB comprimido; el máximo del plan gratuito es 3.
- En local cualquiera puede escribir `cf-connecting-ip` y evitar el límite. Publicado, no.
- `vp dev` muestra al arrancar un aviso sobre `node:process`. La aplicación funciona igual.

## Cómo se verifica
- Los 36 E2E, contra la compilación servida por workerd.
- `pnpm run test:integration`, dentro de workerd ([ADR-0028](0028-pruebas-en-workerd.md)).
