# Spec · Migración de Tailwind a CSS Modules

| Campo | Valor |
|---|---|
| Versión | 0.1 |
| Fecha | 2026-12-08 |
| Historia | Transversal y técnica: no añade nada que el usuario pueda hacer. Sin ticket |
| Implementa | Ningún RF. Conserva lo que fijan [acceso](acceso.md) y [consultas](consultas.md) |
| Estado | **Cerrada sin implementar** (2026-12-21): la migración al [stack objetivo](../docs/stack-objetivo.md) cambió también React por Vue, así que el catálogo se escribió de nuevo ([ADR-0030](../docs/adr/0030-scss-modules-y-reka-ui.md)). De aquí salieron las capas (V-07) y comparar capturas (V-03) |
| Código | `src/ui/`, `src/app/` · verificación: `pnpm run check`, `pnpm run build` y Playwright |

## 1. Contexto

CondominIA usa Tailwind y Shadcn/UI ([ADR-0014](../docs/adr/0014-design-system.md)). Esta spec planifica cambiar Tailwind por **CSS Modules con variables CSS**, sin que el usuario note nada. Un refactor no suele llevar spec ([cuándo no usar SDD](../docs/sdd/cuando-no-usar-sdd.md)); este sí, por su tamaño y porque se hará más adelante.

**Por qué CSS Modules** (investigado el 2026-12-08):

| Alternativa | Por qué no |
|---|---|
| vanilla-extract | [Turbopack todavía experimental](https://vanilla-extract.style/documentation/integrations/next/) |
| StyleX | [Obliga a configurar Babel y PostCSS](https://stylexjs.com/docs/learn/installation/nextjs) |
| Mantine | [Sus componentes no son Server Components](https://mantine.dev/guides/next/) |
| styled-components | [Lo mantiene casi una sola persona](https://github.com/styled-components/styled-components) |
| CSS con `@scope` | [Disponible en todos los navegadores solo desde marzo de 2026](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@scope) |

CSS Modules [viene con Next.js](https://nextjs.org/docs/app/getting-started/css), y [Radix admite cualquier CSS](https://www.radix-ui.com/primitives/docs/guides/styling).

**Cuándo no hacerla:** si se decide una app nativa con React Native (P-01). No usa CSS, y Tailwind sí tiene un camino hacia ella (NativeWind).

**Punto de partida** (commit `70b6c56`). Al empezar, se vuelve a medir:
- 26 archivos con clases de Tailwind: los 11 de `src/ui/` y 15 de `src/app/`.
- `cn` en los 11 componentes; `class-variance-authority` en `alert`, `badge` y `button`; `radix-ui` en `badge`, `button`, `label` y `sheet`.
- Colores fuera de los tokens en `(app)/layout`, `nav-links`, `badge`, `button` y `sheet`.

**Supuestos:**
- S-01. Las versiones y razones de arriba siguen vigentes. Se comprueban al empezar.

**Alcance:** estilos de `src/ui/` y `src/app/`, las dependencias de Tailwind y la documentación.

**Fuera de alcance:** cualquier cambio visual, incluido agrandar los botones (P-02); pantallas nuevas; sustituir Radix o los iconos; una app nativa.

## 2. Lenguaje del dominio

| Término | En código | Significado |
|---|---|---|
| Módulo de estilos | `*.module.css` | CSS de un componente, junto a él. Sus clases no chocan con las de otro |
| Token | `--primary`, … | Valor de diseño con nombre de uso (ADR-0014) |
| Capa | `@layer` | Grupo de reglas CSS. Una capa posterior gana siempre a una anterior |
| Captura de referencia | — | Imagen de una pantalla antes de migrar, con la que Playwright compara |

## 3. Reglas

| ID | Regla | Origen |
|---|---|---|
| V-01 | La migración nunca empieza sin: (a) P-01 respondida; (b) los E2E de la S8 en verde; (c) las capturas de referencia de V-02. | Spec |
| V-02 | Hay una captura de referencia por cada combinación de pantalla, tema (claro y oscuro) y ancho (390 y 1280 px). Pantallas: iniciar sesión, los tres Inicios, las cuatro tablas, los dos formularios abiertos, el menú del teléfono, "No tienes permiso", "Cuenta desactivada" y el error de carga. | Spec |
| V-03 | Ninguna pantalla cambia: cada captura difiere de su referencia como máximo en el 1 % de los píxeles. Las referencias nunca se regeneran para que pase un commit de la migración. | Spec |
| V-04 | Nada de lo que fijan acceso y consultas cambia, ni el uso con teclado: foco visible, orden de tabulación y cerrar un panel con Escape. | Spec |
| V-05 | Al terminar, no queda ninguna clase de Tailwind ni ninguna de estas dependencias: `tailwindcss`, `@tailwindcss/postcss`, `cn` y `class-variance-authority`. `radix-ui` y `lucide-react` se quedan. | Spec |
| V-06 | Los colores salen siempre de un token. Un color literal solo aparece donde se definen los tokens, en `globals.css`. | ADR-0014 |
| V-07 | Una pantalla siempre gana a un componente: lo que `src/app/` indica en `className` prevalece sobre el estilo de `src/ui/`, sin depender del orden de los `import` y sin `!important`. | Spec |
| V-08 | Los estilos nunca añaden JavaScript al navegador: ningún archivo pasa a ser Client Component por la migración. | ADR-0013 |
| V-09 | Cada commit migra un componente o una pantalla y queda en verde por sí solo. | ADR-0009 |
| V-10 | Un ADR nuevo, con el siguiente número libre, reemplaza al ADR-0014 y nombra las dependencias que se quitan. | G3 |

## 4. Criterios de aceptación

```gherkin
Escenario 1: no empieza sin red de seguridad (V-01)
  Dado que falta P-01, los E2E o alguna captura de referencia
  Cuando alguien pide migrar
  Entonces no se cambia ningún estilo y se dice qué falta

Escenario 2: todo se ve igual (V-02, V-03)
  Dado las capturas de referencia
  Cuando Playwright las compara al terminar cada commit
  Entonces ninguna difiere en más del 1 % de los píxeles

Escenario 3: todo funciona igual (V-04)
  Cuando se ejecutan los E2E, sin modificarlos
  Entonces pasan

Escenario 4: solo con teclado (V-04)
  Dado una administración en Privadas
  Cuando llega con Tab a "Nueva privada", pulsa Intro y luego Escape
  Entonces el panel se abre y se cierra
  Y el foco, siempre visible, vuelve a "Nueva privada"

Escenario 5: no queda Tailwind (V-05)
  Cuando se buscan las cuatro dependencias en package.json y sus imports en src/
  Entonces no aparece ninguna
  Y la web compila

Escenario 6: colores solo en los tokens (V-06)
  Cuando un archivo de src/ distinto de globals.css usa un color literal
  Entonces pnpm run check falla y nombra el archivo

Escenario 7: la pantalla gana al componente (V-07)
  Dado un Card con su relleno y una pantalla que le indica otro
  Cuando se abre la pantalla en producción
  Entonces se ve el relleno de la pantalla

Escenario 8: sin JavaScript nuevo (V-08)
  Cuando se comparan los archivos con "use client" antes y después
  Entonces no hay ninguno nuevo

Escenario 9: cada commit se sostiene solo (V-09)
  Cuando se revisa cualquier commit de la migración
  Entonces pasan pnpm run check y pnpm run build

Escenario 10: la decisión queda escrita (V-10)
  Cuando se abre el PR
  Entonces G3 pasa sin excepción y el ADR-0014 figura como reemplazado
```

## 5. Contrato de datos e interfaz

**Los componentes conservan sus nombres y propiedades**: `<Button variant="destructive" size="sm">` se usa igual. Cada uno tiene su módulo al lado:

```tsx
// src/ui/button.tsx
<Comp data-variant={variant} data-size={size} className={classNames(styles.button, className)} {...props} />
```

```css
/* src/ui/button.module.css */
@layer ui {
  .button { background: var(--primary); color: var(--primary-foreground); }
  .button[data-variant="destructive"] { background: var(--destructive); }
}
```

- **Variantes:** atributos `data-*`, que `Button` ya tiene. Sustituyen a `class-variance-authority`.
- **`classNames(...)`:** función propia que une clases y omite las vacías, con su test. Sustituye a `cn`.
- **Capas al terminar:** `globals.css` empieza con `@layer reset, ui, app;`. Los módulos de `src/ui/` van en `ui` y los de `src/app/`, en `app` (V-07).
- **Opacidad:** `bg-primary/90` pasa a `color-mix(in oklab, var(--primary) 90%, transparent)`.

**Mientras conviven:** Tailwind pone sus utilidades en una capa, y el CSS **sin** capa gana a cualquiera. Un módulo sin capa anularía las clases de Tailwind que le pasa una pantalla. Por eso `globals.css` se importa primero y empieza así, con `ui` antes de `utilities`:

```css
@layer theme, base, components, reset, ui, utilities, app;
```

**Orden:**

| Fase | Qué | Termina cuando |
|---|---|---|
| 0 | Capturas de referencia y ADR | V-01 se cumple |
| 1 | `Button` como prueba, con las capas y `classNames` | El estudiante lo aprueba. **Si no convence, se revierte y se acaba aquí** |
| 2 | El resto de `src/ui/`: primero los simples (`skeleton`, `label`, `input`, `textarea`, `card`); después `badge`, `alert`, `table`, `native-select`; al final, `sheet` | No hay Tailwind en `src/ui/` |
| 3 | `src/app/`: iniciar sesión, armazón y menú, tablas, formularios, Inicio | No hay Tailwind en `src/app/` |
| 4 | Reset propio en lugar del de Tailwind; quitar dependencias, `postcss.config.mjs`, `components.json`, el alias `@/`, y `@theme` y `@custom-variant` de `globals.css`; documentación | Pasan todos los escenarios |

**Deshacer:** hasta la fase 4 Tailwind sigue instalado, así que basta revertir los commits. No hay datos ni migraciones de base.

## 6. Seguridad y privacidad

- **Autorización y aislamiento:** sin cambios. Los E2E de acceso y consultas lo comprueban (V-04).
- **Datos personales:** las capturas usan solo los [datos de prueba](../docs/datos-de-prueba.md), que son ficticios: `condominia` es un repo público.
- **Cadena de suministro:** se quitan cuatro dependencias y no se añade ninguna en producción.
- **Auditoría, entradas, concurrencia, credenciales, pases y costo:** N/A, solo cambian los estilos.

## 7. Preguntas abiertas y cambios pendientes

| # | Tema | Estado |
|---|---|---|
| P-01 | ¿Por qué se migra y habrá app nativa? Si la hay, esta spec se descarta. | Abierta. **Bloquea el inicio** (V-01) |
| P-02 | Los botones miden 36 px: cumplen el mínimo AA de WCAG 2.2 (24 px), pero no los 44 pt de Apple ni los 48 dp de Material. ¿Se agrandan? Sería un cambio aparte, antes o después. | Abierta |
| P-03 | ¿Cuándo? El temario de la S8 pide Tailwind y Shadcn/UI, y ninguna sesión incluye esta migración. | Abierta. *Sugerido*: tras cerrar el curso |
| P-04 | El 1 % de diferencia (V-03) es una propuesta: se ajusta en la fase 0 si el texto varía entre equipos. | Abierta |
| P-05 | Si para entonces hay historias de Storybook o un test del catálogo (S8), sus archivos entran en el alcance. | Revisar al empezar |

## 8. Historial

| Versión | Fecha | Cambio |
|---|---|---|
| 0.1 | 2026-12-08 | Primera versión, para implementar más adelante |
