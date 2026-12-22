# CLAUDE.md

Repositorio de la aplicación **CondominIA**: producto, specs y código. El seguimiento del curso (lecciones, plan y bitácora) vive en el repo `Agentic-Engineer`; aquí solo está lo que forma parte de la aplicación.

## Fuentes de verdad
- Producto: `docs/prd/prd.md` (RF, RN, RNF y preguntas abiertas).
- Backlog: `docs/backlog/historias.md` (criterios G/W/T) y `docs/backlog/tickets.md` (prioridad y dependencias).
- Stack: `docs/stack.md`. Léelo antes de añadir una dependencia o elegir una tecnología.
- Specs: `specs/hu-NN-*.md`. Se implementa **desde la spec**, nunca desde el chat.

## Spec Driven Development
- Toda historia se implementa a partir de su spec. Antes de implementarla, la spec pasa por la skill `revisar-spec` y necesita nota A o B.
- Un hueco encontrado en el código se corrige **primero en la spec**: se sube la versión, se añade el escenario y después se cambia el código.
- Cada escenario implementado de la spec tiene un test con su mismo nombre ("Escenario N: …"). Lo verifica `src/specs.test.ts`; si una historia está a medias, la spec declara la fila "Escenarios implementados".
- Una decisión técnica que cuesta revertir lleva un ADR en `docs/adr/`, en el mismo PR. Un cambio de módulo, puerto o adaptador actualiza `docs/arquitectura.md`.
- Para crear una spec nueva, parte de `.claude/skills/revisar-spec/plantilla-spec.md`.
- El trabajo que no es una historia (refactor, bug ya cubierto, spike, configuración) puede ir sin spec si cumple `docs/sdd/cuando-no-usar-sdd.md`. Ante la duda, spec.

## Código
- TypeScript estricto. Verificación: `pnpm run check` (vue-tsc, lint y formato con Vite+, y Vitest con umbrales de cobertura). `pnpm run format` arregla el formato. La cobertura es un piso, no una prueba: `pnpm run mutation` (Stryker) muestra si los tests comprueban algo.
- La aplicación corre en un Worker de Cloudflare, no en Node: sin procesos ni disco, y con una conexión a la base por petición (ADR-0022).
- Dominio puro en `src/<módulo>/`; los adaptadores van en subcarpetas (por ejemplo, `in-memory/`). Los errores de negocio son valores (`Result`), no excepciones.
- Interfaz: antes de escribir una pantalla, busca la pieza en `src/ui/` y su ejemplo en `*.stories.ts`; toda tabla es `DataTable`. Si falta una pieza, se añade al catálogo con su historia, no en la pantalla. Los colores, solo de los tokens de `src/ui/global.scss`, y los estilos, en `<style module lang="scss">`. Lo verifica `src/design-system.test.ts`.
- Solo se construye lo de la sesión en curso. Si algo pertenece a otra sesión, se avisa y se anota.

## Git
- Trabaja en la rama de la sesión, `sesion-NN-slug`, con el mismo nombre que en el repo del curso.
- Commits pequeños, en español, con prefijo: `docs:`, `feat:`, `test:`, `chore:`, `fix:`.
- El harness bloquea los commits en `main` y el borrado de ramas. Si un bloqueo te detiene, no lo rodees: avísame.
- El harness también bloquea cualquier commit si `pnpm run check` falla o si hay tests apagados (`.skip`, `.only`, `.todo`): solo se hace commit en verde (`.claude/hooks/exigir-verde.sh`). Cada commit tiene que estar en verde **por sí solo**: lo comprueba git con `.githooks/pre-commit`; no uses `--no-verify`.
- Al editar, el harness pregunta antes de cambiar código de `src/` sin ningún test, contrato ni spec en curso (`exigir-test-primero.sh`) y antes de quitar aserciones o tests (`no-debilitar-tests.sh`). Si pregunta, explica por qué el cambio es legítimo; no lo rodees.
- Antes de cada push, git busca secretos y ejecuta los E2E (`.githooks/pre-push`): hace falta `pnpm run db:start`, y **reinicia la base local**. No uses `--no-verify`.
- Los PR los aprueba y fusiona el estudiante en GitHub.

## Idioma
- Conversación y documentación: español, Markdown limpio.
- Código (identificadores, tipos, comentarios, nombres de archivo): inglés. La traducción de cada término del dominio sale del glosario de la spec (columna "En código").
- Los textos que ve el usuario (mensajes de error, interfaz) siguen en español.
