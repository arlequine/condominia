# ADR-0015 · El catálogo se muestra con Storybook y un test obliga a usarlo

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0030](0030-scss-modules-y-reka-ui.md): usa `@storybook/vue3-vite`, y las historias son `*.stories.ts` |
| Fecha | 2026-12-08 |
| Sesión | S8 |

## Contexto
El [ADR-0014](0014-design-system.md) creó un catálogo en `src/ui/`, pero admite que nada falla si una pantalla usa un color suelto o un `<button>` propio. El propio menú lo hacía: usaba `text-white`. Además, los estados poco frecuentes (un error, una tabla vacía) solo se ven provocándolos en la app.

## Decisión
- **Historias:** cada componente de `src/ui/` aparece en alguna historia (`*.stories.tsx`, junto a él), con sus estados y en los dos temas. Usamos `storybook` con `@storybook/nextjs-vite`, que simula Next.js, y `@storybook/addon-a11y`, que revisa la accesibilidad. Solo son de desarrollo y sin telemetría.
- **Regla:** `src/design-system.test.ts` falla si:
  - una pantalla usa un `<button>`, `<input>`, `<select>`, `<textarea>`, `<label>` o `<table>` propio, o importa `radix-ui`. Se permite `<input type="hidden">`, que no se ve;
  - cualquier componente o pantalla usa un color que no es un token;
  - un componente del catálogo no está en ninguna historia.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Documentar el catálogo en Markdown con capturas | Envejece: una historia usa el componente real |
| Una página `/catalogo` en la propia app | Llegaría a producción, y habría que programar el cambio de estados |
| La regla solo en `CLAUDE.md` | Una regla escrita se olvida; un test bloquea el commit |
| ESLint con reglas a medida | Una herramienta más para tres comprobaciones de texto |

## Consecuencias
- Un agente encuentra ejemplos que copiar, y no puede salirse del catálogo sin que el test lo diga.
- Un componente nuevo cuesta también su historia.
- El test lee texto, no entiende el código: no ve un color construido por partes (`"bg-" + color`).

## Cómo se verifica
`npm run check` ejecuta la regla. **Nada falla todavía si una historia se rompe al mostrarse**: `npm run build-storybook` comprueba solo que compilan.
