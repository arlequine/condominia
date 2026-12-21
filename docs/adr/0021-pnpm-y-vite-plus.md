# ADR-0021 · pnpm instala las dependencias y Vite+ revisa y formatea el código

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 1 |

## Contexto
El proyecto usaba npm con rangos `^`: una instalación sin lockfile podía traer una versión publicada minutos antes. Tampoco tenía linter ni formateador: solo TypeScript y los tests revisaban el código. El stack objetivo pide pnpm y Vite+, y `vue-tsc` para los archivos `.vue`.

## Decisión
- **pnpm**, con la versión fijada en `packageManager` y activada con Corepack.
  - Versiones exactas (`saveExact`).
  - Una versión nueva espera 24 h antes de poder instalarse (`minimumReleaseAge`).
  - Solo `esbuild` puede ejecutar código al instalarse. Con cualquier otro paquete, la instalación falla.
  - Nunca instala por su cuenta antes de un script (`verifyDepsBeforeRun: false`): el `pre-commit` corre la suite en una carpeta temporal que enlaza el `node_modules` del repo, y lo cambiaría.
- **`vite-plus`**, por ahora solo para lint (Oxlint) y formato (Oxfmt), con `vp`. Se configura en `vite.config.ts`. Next.js sigue compilando la web, y Vitest conserva su configuración.
  - Solo las reglas de la categoría `correctness`, como errores y con información de tipos. Las que chocan con un uso deliberado se apagan ahí, con su motivo.
  - Ancho de 160, el que ya tenía el código: es el que menos líneas cambió.
  - No formatea Markdown, YAML, JSON ni CSS. `pnpm run check` no arregla nada: solo avisa.
- **`typescript` 6**, y no el 7: `vue-tsc` 3.4.4 falla al arrancar con el 7.1.2. Vuelve al 7 cuando una versión estable de `vue-tsc` lo admita.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Seguir con npm | No es el gestor del stack objetivo, y las reglas de instalación quedarían repartidas |
| ESLint y Prettier | Dos herramientas y varios complementos para lo que hace una |
| `vp migrate` | Cambia también scripts, imports y hooks. Aquí se quería solo lint y formato |
| Activar las reglas de estilo | Cientos de avisos que nadie corregiría, y que taparían los importantes |
| Las reglas de React y Next.js | Ese código se reemplaza en esta misma migración |

## Consecuencias
- El cambio de npm a pnpm no movió ninguna versión: el lockfile se convirtió con `pnpm import` y se comparó con el anterior.
- Una corrección urgente publicada hoy no se puede instalar hasta mañana, salvo con una excepción en `minimumReleaseAgeExclude`.
- `vite-plus` trae su propio Vitest. El del proyecto tiene que ser el mismo, o hay dos copias: se actualizan a la vez.
- pnpm no deja ver paquetes que no se declaran. Stryker ya no encuentra solo su complemento de Vitest: está en `plugins`, en `stryker.config.json`.
- El formateo inicial está en un commit propio, anotado en `.git-blame-ignore-revs`.
- La ablación (`evals/harness/ablation/`) sigue instalando con npm: parte de un commit anterior a este cambio.

## Cómo se verifica
- `pnpm run check` falla si el lint encuentra un error o si un archivo no está formateado. Corre en cada commit y en la CI (G2).
- La CI instala con `--frozen-lockfile`: falla si el lockfile no corresponde a `package.json`.
- Nada comprueba que el Vitest del proyecto sea el de `vite-plus`.
