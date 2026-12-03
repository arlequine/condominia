# Auditoría de las reglas del harness contra el historial de git

| Campo | Valor |
|---|---|
| Fecha | 2026-12-01 |
| Alcance | `origin/main` en `6fa10bd`: 61 commits sin merge y 4 PR fusionados (#1 a #4) |
| Reglas auditadas | `CLAUDE.md`: Git, Código, Idioma y Spec Driven Development |
| Sesión | 6 · Guardarraíles y evals del harness |

## Pregunta

¿Se cumplen las reglas de `CLAUDE.md`? ¿Se cumplen porque algo las impone o solo porque, hasta ahora, nadie se las ha saltado?

## Método

1. **Cada regla se mide desde la fecha en que nace.** La fecha sale del commit que la añadió a `CLAUDE.md` (`git log -S"<texto>" -- CLAUDE.md`) o del commit que añadió su hook (`git log --diff-filter=A`). Lo anterior a esa fecha no cuenta como incumplimiento.
2. **Se usa la evidencia más barata que responde a la pregunta:** `git log`, los archivos de cada PR (`git log <merge>^1..<merge>^2 --name-status`) o la ejecución de `npm run check` en un worktree por commit.
3. **Cada regla se clasifica** según cómo se puede comprobar: con un script (*determinista*), con una heurística que puede fallar o con criterio humano.

Antes de medir, el estudiante predijo: Código 100 %, Git 100 %, Idioma 90 %.

## Resultados

### Git

| Regla | Nace | Sin recorte | Desde que nace | Evidencia | Comprobación |
|---|---|---|---|---|---|
| Commits con prefijo `docs:/feat:/test:/chore:/fix:` | 23-nov (`4d6c2bd`) | 100 % (61/61) | 100 % | ningún commit sin prefijo | determinista |
| Nada directo en `main` | 23-nov (`4d6c2bd`) | 85 % (52/61) | 100 % | 9 commits directos el 19-nov, todos anteriores a `proteger-git.sh` | determinista |
| No borrar ramas | 23-nov | 100 % | 100 % | las 3 ramas fusionadas siguen en `origin` | determinista |
| Commits en español | 23-nov | ~100 % | ~100 % | ningún asunto con verbos en inglés (`add`, `fix`, `update`…) | heurística |

### Código

| Regla | Nace | Sin recorte | Desde que nace | Evidencia | Comprobación |
|---|---|---|---|---|---|
| Commit solo con `npm run check` en verde | 24-nov (`d1e2e5e`) | 94 % (16/17 commits que tocan código) | 100 % | `53a6826` falla por cobertura (95 % < 100 %); es anterior al hook | determinista |
| Sin tests apagados (`.skip`, `.only`, `.todo`) | 24-nov | 100 % | 100 % | ninguno se añadió nunca en `src/` | determinista |
| TypeScript estricto | 23-nov | 100 % | 100 % | `"strict": true` | determinista |
| Errores de negocio como `Result`, no excepciones | 23-nov | 100 % | 100 % | 0 `throw` en código de producción de `src/` y `tools/` | determinista |
| Adaptadores en subcarpetas | 23-nov | 100 % | 100 % | `catalog/in-memory/`, `accounts/in-memory/` | determinista |
| `main` en verde en cada merge | — | 100 % (4/4) | 100 % | `npm run check` pasa en los 4 merges | determinista |

### Idioma

| Regla | Medido | Evidencia | Comprobación |
|---|---|---|---|
| Identificadores, comentarios y nombres de archivo en inglés | ~100 % | ninguna coincidencia en `src/` ni `tools/` con acentos ni palabras del dominio en español | heurística |
| Textos que ve el usuario en español | ~100 % | los mensajes de error están en español (`"Ese correo electrónico ya tiene una cuenta"`) | heurística |

**Ambigüedades de la regla:**
- Los nombres de los tests mezclan idiomas: `"Escenario N: …"` va en español, porque SDD obliga a usar el nombre del escenario, y el resto va en inglés.
- Los `title` de las tools MCP (`"List public assets"`) están en inglés. La regla no dice si cuentan como texto que ve el usuario o como código.

### Spec Driven Development

| Regla | Nace | Medido | Evidencia | Comprobación |
|---|---|---|---|---|
| Spec con `revisar-spec` y nota A/B antes de implementar | 23-nov | 100 % (2/2 historias) | HU-01 v0.3 llega a B antes de `faea7ff`; HU-02 v0.1 se aprueba con B (`5bab5cc`) antes de `53a6826`. HU-01 v0.2 se implementó con nota C antes de que existiera la regla | determinista si la nota queda en la spec |
| Hueco encontrado: primero la spec (versión nueva) y después el código | 23-nov | 100 % (2/2) | `05b10d3` (v0.3) → `faea7ff`; `1d25f53` (v0.3.1) → `ae6b7fb` | criterio |
| Decisión que cuesta revertir → ADR en el mismo PR | 24-nov (`907d83b`) | ~100 % · zona gris | los ADR 0001–0006 cubren Vitest, Stryker, contratos, hooks TDD, MCP y la skill con validador. `parse5` (`b5ee5da`) entra sin ADR; solo aparece en `docs/arquitectura.md` | heurística + criterio |
| Cambio de módulo, puerto o adaptador → `docs/arquitectura.md` | 24-nov (`907d83b`) | 100 % | `tools/site-inspector` → `6267b8f`; `tools/tech-lead-report` → `ea8522f` | heurística |
| Un test por escenario implementado, con el mismo nombre | 23-nov | 100 % | lo impone `src/specs.test.ts` dentro de `npm run check` | determinista |

**Huecos de la regla:**
- HU-02 pasa a v0.1.1 después de implementarse y cambia R-05, pero esa versión no vuelve a pasar por `revisar-spec`. La regla no dice si un cambio en una spec ya aprobada necesita otra revisión.
- `892d259` implementa escenarios que ya estaban en la spec, pero lleva el prefijo `fix:`. Cumple la regla del prefijo pero no su intención.

## Conclusiones

1. **Una regla se audita desde que nace.** Sin ese recorte, Git sale en 85 % y Código en 94 %, y las dos cifras son falsas alarmas.
2. **El cumplimiento lo explican los hooks, no la disciplina.** Las únicas violaciones son anteriores a su hook. Pero los hooks de `.claude/hooks/` solo corren en esta máquina y dentro de Claude Code. Un commit desde la web de GitHub, otra máquina u otro agente no pasa por ninguno de ellos. Lo que se midió es el cumplimiento, no la imposición.
3. **La muestra es pequeña:** 4 PR, un autor y un entorno. Un 100 % sobre 4 PR no demuestra que la regla funcione; solo demuestra que no ha fallado todavía.
4. **Las zonas grises necesitan criterio, no `grep`.** ¿`parse5` es una decisión que cuesta revertir? ¿Un `title` de MCP lo ve el usuario? ¿Una spec aprobada que cambia vuelve a revisión? Estos casos son los que tiene que resolver el juez calibrado de esta sesión.

## Candidatas a guardarraíl de CI

De más a menos determinista:

| # | Guardarraíl | Regla | Habría detectado |
|---|---|---|---|
| G1 | Todos los commits del PR llevan prefijo válido | Git | — (hoy lo cumplen todos) |
| G2 | `npm run check` en verde y sin `.skip`, `.only` ni `.todo` | Código y SDD (escenarios) | `53a6826`, si hubiera llegado a un PR sin los commits siguientes |
| G3 | Cada paquete que el PR añade o quita de `dependencies` o `devDependencies` aparece nombrado en un ADR que el PR añade o modifica, salvo una excepción declarada | ADR | `parse5` (PR #4), solo con la comprobación por paquete: ver la nota |
| G4 | Si aparece una carpeta nueva en `src/` o `tools/`, el PR toca `docs/arquitectura.md` | Arquitectura | — |

**Nota sobre G3 (implementación, 2026-12-03).** La primera versión comprobaba la regla por PR: «¿el PR trae algún ADR?». Probada en retrospectiva sobre el PR #4, daba verde, porque ese PR traía los ADR 0005 y 0006 para las otras dependencias y `parse5` entraba al amparo de ellos. Por eso G3 exige que cada paquete esté nombrado. Lección: el caso que motiva un guardarraíl tiene que estar entre sus tests (`run.test.ts`, «PR #4: …»).

Quedan para evals y juez (no se pueden comprobar con un script): el idioma del código y de la interfaz, si una decisión merece ADR, si el prefijo del commit corresponde al cambio y si una spec que cambia necesita otra revisión.

## Cómo repetir la auditoría

```bash
# Fecha de alta de una regla
git log origin/main --reverse -S"<texto de la regla>" --format='%h %ad %s' --date=short -- CLAUDE.md | head -1

# Commits sin prefijo válido
git log origin/main --no-merges --format='%h %s' | grep -Ev '^[0-9a-f]+ (docs|feat|test|chore|fix): '

# Commits directos en main
git log origin/main --first-parent --no-merges --format='%h %ad %s' --date=short

# Archivos de cada PR
for m in $(git log origin/main --first-parent --merges --format=%h); do
  git log --reverse --format='--- %h %s' --name-status "$m^1..$m^2"
done

# npm run check en cada commit que tocó código
for c in $(git log origin/main --no-merges --reverse --format=%h -- src tools package.json tsconfig.json vitest.config.ts); do
  d=$(mktemp -d); git worktree add -q --detach "$d" "$c"; ln -s "$PWD/node_modules" "$d/node_modules"
  (cd "$d" && npm run -s check >/dev/null 2>&1 && echo "$c VERDE" || echo "$c ROJO")
  git worktree remove --force "$d"
done
```
