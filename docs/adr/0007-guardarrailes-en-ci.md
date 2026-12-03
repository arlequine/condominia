# ADR-0007 · Las reglas que un script puede comprobar las impone la CI, con checks obligatorios en `main`

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-03 |
| Sesión | S6 |

## Contexto
La [auditoría de las reglas contra el historial](../harness/auditoria-reglas.md) dio un 100 % de cumplimiento desde que nació cada regla. Pero las únicas violaciones encontradas eran anteriores a su hook, y los hooks (ADR-0004) solo actúan en esta máquina y dentro de Claude Code. Un commit desde la web de GitHub, otra máquina u otro agente no pasa por ninguno. El agente, además, puede editar los hooks. Lo que se medía era el cumplimiento, no la imposición.

La auditoría también encontró una regla sin hook que se había incumplido: `parse5` entró en el PR #4 sin ADR.

El repo era privado en un plan gratuito, y GitHub no permite proteger ramas en ese caso (HTTP 403). Un check en rojo informaba, pero no impedía el merge.

## Decisión
Las reglas que un script puede comprobar se imponen en cada PR a `main` con GitHub Actions, y un ruleset convierte esos checks en obligatorios.

| Guardarraíl | Workflow · job | Script | Regla |
|---|---|---|---|
| G2 | `guardrails-green.yml` · «G2 · suite en verde» | `tools/guardrails/check-green.sh --require-check` | `npm run check` en verde, sin tests apagados ni saltados, con el resumen de Vitest como evidencia |
| G3 | `guardrails-adr.yml` · «G3 · dependencias con ADR» | `tools/guardrails/adr/main.ts` | Cada paquete que el PR añade o quita está nombrado en un ADR que el PR añade o modifica, o la descripción dice `Sin ADR: <motivo>` |

- **Una sola fuente por guardarraíl.** El hook `exigir-verde.sh` y la CI llaman al mismo `check-green.sh`. El hook avisa antes del commit; la CI impone en el PR.
- **Ruleset «main · guardarraíles»:** checks G2 y G3 obligatorios y atados a GitHub Actions (`integration_id` 15368), PR obligatorio, sin borrado ni force-push. Sin excepciones, tampoco para la administración del repo.
- **El repo pasa a ser público** para que el ruleset funcione. Antes se revisó el historial completo: no tenía secretos, y el único dato personal (el correo de autor) ya era público en los otros repos.
- **G2 y G3 van en workflows separados.** G3 se dispara también al editar la descripción (`edited`); G2 no. Si G2 se relanzara al editar la descripción con el job saltado, ese «skipped» sustituiría a un rojo anterior del mismo commit y el check pasaría.
- **La descripción del PR es texto de un tercero:** entra en G3 solo por `env:` y nunca se interpola en `run:`.
- **Las actions se fijan por SHA**, con la versión en un comentario. El token es de solo lectura y no se guarda en el checkout.
- **Cada guardarraíl tiene tests de sus casos negativos** (que diga rojo cuando debe), y el caso que lo motivó es uno de ellos. G2 ejecuta sus tests en la propia CI antes de juzgar el PR.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Solo hooks (ADR-0004) | Son locales y el agente puede editarlos |
| CI sin ruleset (repo privado en plan gratuito) | Un check en rojo no bloquea el merge |
| GitHub Pro | Tiene coste, para un repo de estudio sin nada que ocultar |
| Hooks de git (`pre-commit`) | También son locales y se saltan con `--no-verify` |
| G3 por PR: «¿el PR trae algún ADR?» | Probado sobre el PR #4, daba verde: `parse5` entraba al amparo de los ADR de las otras dependencias |
| Contar como cambio de G3 una subida de versión | Actualizar no es decidir; habría excepciones en casi cada PR |
| Excepción de G3 con una etiqueta del PR | El agente la pone con `gh` igual que una línea, y sin motivo escrito que revisar |
| Un solo workflow con `edited` para G2 y G3 | Editar la descripción podría convertir un G2 rojo en verde (ver la decisión) |

## Consecuencias
- Nada entra en `main` con la suite en rojo o con una dependencia nueva sin ADR ni excepción, venga de quien venga.
- Cada PR espera unos 20 s a G2 y unos 10 s a G3.
- Si un check falla por un motivo ajeno al PR (GitHub caído, la action de una tercera parte retirada), el merge se bloquea hasta arreglarlo o desactivar el ruleset a propósito.
- **Lo que no detectan:**
  - La excepción de G3 la puede escribir el agente que abre el PR. Que el motivo sea válido lo tiene que juzgar alguien: el agente revisor (pendiente en esta sesión) y, al final, la persona que fusiona.
  - G3 comprueba que el ADR **nombra** el paquete, no que **justifica** la decisión.
  - Un PR que cambia un guardarraíl y sus tests a la vez pasa. Eso lo tiene que ver quien revisa.
- **Pendientes:**
  - G1 (prefijo de los commits) y G4 (carpeta nueva → arquitectura) quedan para más adelante en la S6.
  - Los tests de los hooks (`.claude/hooks/test-*.sh`) todavía no corren en la CI.
  - Proteger `.claude/**` con reglas de permisos sigue *sugerido* (ADR-0004).

## Cómo se verifica
- `bash tools/guardrails/test-check-green.sh` (6 casos, también en la CI) y `npx vitest run tools/guardrails` (G3, incluido el caso del PR #4).
- `gh api repos/arlequine/condominia/rules/branches/main` muestra las reglas activas.
- Un PR que viola G2 o G3 queda en estado `BLOCKED`, y el botón de merge está desactivado.
