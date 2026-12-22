# ADR-0005 · El harness lee sitios con un servidor MCP propio, local y de solo lectura

| Campo | Valor |
|---|---|
| Estado | Aceptado, enmendado por [ADR-0027](0027-asistente-en-workers.md) |
| Fecha | 2026-11-25 |
| Sesión | S5 |

## Contexto
La Skill de Tech Lead (S5) audita la accesibilidad y el SEO técnico de un sitio, y necesita datos de ese sitio: qué archivos publica, si tiene `robots.txt` y `sitemap.xml` y qué declaran. CondominIA todavía no tiene interfaz (llega en la S8), así que el primer sitio auditado es `arlequin-dev`, ya construido en su `dist/`.

El contenido de un sitio es **entrada no confiable**. Si una herramienta devuelve HTML o XML sin procesar, cualquier texto de la página llega al contexto del modelo, incluido un "ignora tus instrucciones" (inyección de prompt). Y si la herramienta acepta una URL cualquiera, puede leer lo que la máquina alcance, incluida la red local (SSRF).

Las pistas de MCP (`readOnlyHint`, `openWorldHint`) no resuelven esto: son avisos para el cliente, no garantías. Las reglas de permisos de Claude Code son por herramienta y no miran los argumentos. El límite tiene que ponerse en el código del servidor.

## Decisión
Usamos `site-inspector`, un servidor MCP propio en `tools/site-inspector/`:

- **Transporte stdio**: Claude Code lo lanza como proceso hijo desde `.mcp.json` (alcance `project`). stdout es el canal del protocolo y todos los logs van a stderr.
- **Sin red**: solo lee la carpeta indicada en `SITE_INSPECTOR_ROOT` (por defecto `../arlequin-dev/dist`). No sigue enlaces simbólicos: los reporta en `skipped` o en `errors`.
- **Dos tools de solo lectura**, `list_public_assets` y `read_sitemap`, con `outputSchema`. Devuelven datos estructurados (rutas, tamaños, URLs, errores), nunca el contenido de los archivos.
- **Un hallazgo no es un error**: que falte el sitemap o que esté mal formado es un resultado normal (`found: false`, `valid: false`). `isError: true` queda para cuando la herramienta no puede hacer su trabajo, por ejemplo si la raíz no existe.
- **Permisos explícitos**: `.claude/settings.json` permite (`allow`) solo esas dos tools. El servidor no se aprueba en un archivo versionado (`enabledMcpjsonServers`): cada persona lo aprueba al abrir el repo.

## Alternativas descartadas
| Alternativa | Por qué no |
|---|---|
| Leer la URL pública por HTTP | Abre la puerta al SSRF y hace que los tests dependan de la red. Queda como *sugerido*, con una lista de orígenes permitidos |
| El MCP de Playwright, ya conectado | Navega por cualquier sitio y devuelve el contenido de la página tal cual: justo lo que hay que evitar |
| Que el agente use `cat` y `grep` sobre `dist/` | Sin estructura ni límites. El validador de la Skill no tendría un contrato contra el cual validar |
| Transporte HTTP | Exige un proceso siempre en marcha y autenticación. Para uso local, stdio basta |
| Analizar el XML con expresiones regulares | No distingue un XML mal formado de uno válido. Usamos `fast-xml-parser` |

## Consecuencias
- La Skill recibe datos con forma conocida y verificable (`outputSchema`), y la frontera de lectura está en el código, con tests.
- Se audita el **sitio construido**, no el que está en producción: si `dist/` no está al día, los hallazgos tampoco. Antes de auditar hay que construir el sitio (`npm run build` en el repo auditado).
- `main.ts` corre en un proceso hijo que la cobertura de v8 no ve. Queda fuera de la cobertura y de Stryker, y lo verifica un test de punta a punta por stdio.
- Con la raíz por defecto relativa, el servidor depende de que Claude Code se abra en la raíz de `condominia` y de que `arlequin-dev` esté al lado. Para otro sitio, se cambia `SITE_INSPECTOR_ROOT` sin tocar `.mcp.json`.
- Cada dependencia nueva (`@modelcontextprotocol/sdk`, `zod`, `fast-xml-parser`) amplía la superficie que se revisará en la S13.

## Cómo se verifica
- `list-public-assets.test.ts` y `read-sitemap.test.ts` fallan si una tool sigue un enlace simbólico fuera de la raíz, devuelve contenido de un archivo externo o marca un hallazgo como `isError`.
- `server.test.ts` falla si cambian las tools expuestas, sus pistas de solo lectura o su `outputSchema`.
- `main.test.ts` lanza el proceso real y falla si algo que no es JSON-RPC sale por stdout o si el servidor arranca sin `SITE_INSPECTOR_ROOT`.
- `npm run mutation` incluye `tools/` (98.35 % en la S5, con 4 mutantes equivalentes arbitrados).
- Nada falla si alguien agrega a `allow` una tool nueva sin revisarla: eso lo cubre la revisión del PR.
