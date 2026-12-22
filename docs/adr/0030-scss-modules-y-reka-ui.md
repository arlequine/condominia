# ADR-0030 · El design system son componentes propios de Vue, con SCSS Modules y Reka UI

| Campo | Valor |
|---|---|
| Estado | Aceptado |
| Fecha | 2026-12-21 |
| Sesión | Migración al [stack objetivo](../stack-objetivo.md), pieza 5 |

Reemplaza al [ADR-0014](0014-design-system.md). Conserva sus tokens, sus colores, los dos temas y el selector nativo.

## Contexto
El estudiante decidió cambiar Tailwind por SCSS Modules, React por Vue y prescindir de Shadcn/UI. El catálogo se escribe de nuevo, y nadie debería notar el cambio al usar la web.

## Decisión
- **Estilos:** cada componente lleva los suyos en `<style module lang="scss">`, que compila `sass-embedded`. `module` hace que una clase solo exista en su archivo.
- **Tokens:** variables CSS en `src/ui/global.scss`, con un valor por tema. Ningún otro archivo usa un color literal; para aclarar uno, `color-mix` sobre un token.
- **Capas:** el catálogo escribe en `@layer ui` y las pantallas, sin capa. Así una pantalla siempre gana a un componente, sin `!important` y sin depender del orden de los `import`.
- **Variantes:** con atributos `data-*` (`data-variant="ghost"`), que se leen en el inspector y no necesitan una librería.
- **Comportamiento accesible:** `reka-ui`, sin estilos, solo dentro de `src/ui/`. Es el equivalente de Radix para Vue. Los iconos son de `@lucide/vue`.
- **Tema:** una cookie, `color-theme`, que un script de `index.html` aplica antes de pintar nada. La anterior, `theme`, solo la leía el servidor, así que cada persona vuelve a elegir una vez.
- **Se quitan** `tailwindcss`, `@tailwindcss/postcss`, `class-variance-authority`, `cn`, `radix-ui` y `lucide-react`.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Módulos en archivos `.module.scss` aparte | Vue los admite dentro del componente: un archivo menos que abrir por pieza |
| `<style scoped>` | Alcanza también al elemento raíz de los componentes hijos, y una clase mal escrita no falla. Con `module`, `vue-tsc` la detecta |
| shadcn-vue | Está hecho sobre Tailwind |
| Vuetify o PrimeVue | Traen su propio aspecto; adaptarlo exige rodear su código |
| Escribir el panel sin `reka-ui` | Encerrar el foco, devolverlo y cerrar con Escape es fácil de hacer mal |

## Consecuencias
- El CSS se escribe y se mantiene aquí: 13 componentes y sus variantes. No hay una CLI que copie uno nuevo.
- Los textos del catálogo de Storybook y sus historias no cambian; son archivos `*.stories.ts` ([ADR-0015](0015-storybook.md)).
- `@parcel/watcher`, que llega con Sass, no puede ejecutar su script de instalación: solo sirve para vigilar archivos desde la línea de comandos.

## Cómo se verifica
- `src/design-system.test.ts`: piezas propias, colores sueltos, estilos sin `module` y componentes sin historia.
- Al migrar se compararon 64 capturas de antes y después (16 pantallas, dos temas, dos anchos): 58 idénticas y 6 con un 0,02 % distinto. **Fue una vez: nada compara capturas en la CI.**
