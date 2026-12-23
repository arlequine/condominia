# ADR-0029 · La CI busca secretos y workflows inseguros, y Dependabot propone las versiones nuevas

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-22 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md) |

## Contexto
El repositorio es público y sus workflows usan una llave de Anthropic. Un secreto subido por error queda en el historial aunque se borre después, y un workflow mal escrito puede entregar los suyos a quien abra un PR. Hasta ahora nada lo comprobaba.

## Decisión
- **`tools/security/scan.sh`** (`pnpm run security`) hace lo mismo en local y en la CI, en cada PR:
  - **gitleaks** busca secretos en todo el historial;
  - **actionlint** encuentra errores en los workflows;
  - **zizmor** encuentra permisos de más, inyecciones y actions sin fijar.
- **Cada programa corre en Docker**, sin red y con el repositorio en solo lectura, y su imagen está fijada por su huella. Un programa alterado no podría cambiar el código ni enviarlo.
- **OWASP ZAP** (añadido en la S13) escanea la web en marcha con `tools/security/zap.sh`, en modo pasivo y también con la imagen fijada. Necesita la red del equipo para llegar a ella.
- **Dependabot** abre PR cada semana para los paquetes, las actions y la imagen de la base. Espera 7 días desde que sale una versión. Pasan la misma CI que los demás y los fusiona una persona.
- **Antes de subir** (añadido en la S13), `.githooks/pre-push` ejecuta el mismo script, y GitHub rechaza las llaves que reconoce (*push protection*). En un repositorio público, encontrarla en el PR llega tarde.
- **El hook de cada commit no cambia:** cada commit sigue en verde por sí solo ([ADR-0009](0009-cada-commit-en-verde.md)). El stack objetivo propone correr la suite solo antes del push; esa decisión queda abierta.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Las actions oficiales de cada programa | Tres piezas de terceros más dentro de la CI, y en local habría que hacerlo de otra forma |
| Instalarlos como paquetes de npm | No los publican sus autores en npm |
| Renovate | Hace lo mismo con una aplicación externa con permiso de escritura |

## Consecuencias
- Un secreto que ya se subió bloquea todos los PR hasta que se trata. **Primero se anula la llave**; quitarla del historial no basta.
- `.gitleaks.toml` admite un solo valor: la clave publicable del Supabase local, que era igual en todos los equipos.
- Dependabot no actualiza las tres imágenes de `scan.sh`, la de `zap.sh` ni el `override` de Vite de `pnpm-workspace.yaml`. Este último hay que cambiarlo a mano junto con Vite+.

## Cómo se verifica
Sembrando fallos en una copia: una llave de GitHub añadida y borrada en el commit siguiente, una action sin fijar y el título de un PR dentro de un comando. Los detectó todos. El hook se comprueba con `bash tools/guardrails/test-pre-push.sh` (8 comprobaciones, también en la CI). **Dependabot no se puede probar antes de fusionar.**
