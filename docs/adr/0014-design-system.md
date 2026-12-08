# ADR-0014 · El design system es Tailwind con componentes de Shadcn/UI copiados al repo

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-08 |
| Sesión | S8 |

## Contexto
La web de la S7 es HTML sin estilos. El temario pide Tailwind y Shadcn/UI, y que el agente reutilice un catálogo en lugar de inventar piezas. Un agente copia lo que ve en el repo: sin catálogo, cada pantalla acaba con sus propios botones y colores.

## Decisión
- **Estilos:** `tailwindcss` 4, compilado con `@tailwindcss/postcss`. Solo intervienen al compilar.
- **Tokens:** los colores y el radio son variables CSS en `src/app/globals.css`, con nombre de uso (`primary`, `destructive`). Los componentes nunca usan un color de la paleta, como `red-600`.
- **Tema claro y oscuro:** cada token de color tiene dos valores y el sistema del usuario elige (`prefers-color-scheme`). Sin selector propio: no hace falta JavaScript ni guardar la preferencia.
- **Marca:** blanco, `#009DAE`, `#71DFE7` y `#C2FFF9`. El texto sobre `#009DAE` es oscuro (`#0B2A30`, contraste 4.64): con blanco es 3.26, por debajo del 4.5 de WCAG AA. Por lo mismo, `#009DAE` no se usa como color de letra.
- **Componentes:** los de Shadcn/UI, copiados en `src/ui/`. Son código nuestro: se leen, se editan y se mantienen aquí. Dependen de:
  - `cn`: une clases de Tailwind y resuelve las que chocan;
  - `class-variance-authority`: define las variantes, como `destructive`;
  - `radix-ui`: el comportamiento accesible;
  - `lucide-react`: los iconos.
- **Selector nativo:** usamos `NativeSelect`, que envuelve un `<select>`, y no el `Select` de Radix.
- **Tema claro y oscuro:** cada token tiene dos valores y la clase de `<html>` elige. La preferencia va en una cookie (`src/web/theme.ts`) y la cambia una Server Action. Sin cookie, el tema es claro.
- **Alias `@/`** para `src/`: lo necesita la CLI de Shadcn. El código propio sigue con rutas relativas.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Una librería cerrada (MUI, Mantine) | Personalizarla exige rodear su código, que el agente no tiene a la vista |
| Componentes propios desde cero | La accesibilidad (foco, teclado) cuesta más que mantener una copia |
| Instalar la CLI `shadcn` como dependencia | Solo se usa al añadir un componente: basta `npx` |
| El tema en `localStorage` (o `next-themes`) | El servidor no puede leerlo: hace falta un script en el navegador para evitar un parpadeo |
| El `Select` de Radix | Obliga a un Client Component para lo que el navegador ya hace |

## Consecuencias
- Cambiar un color es editar su token en `globals.css`, en los dos temas.
- Las mejoras de Shadcn/UI no llegan solas: hay que volver a copiar el componente y revisar el diff.
- Cada pantalla tiene que verse bien en los dos temas, y nadie puede elegir uno distinto al de su sistema.

## Cómo se verifica
`npm run build` falla si un componente no compila. Que las pantallas usen el catálogo y los tokens lo comprueba un test ([ADR-0015](0015-storybook.md)).
