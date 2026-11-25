# Arquitectura

Estado en la S5. Este documento se actualiza en el mismo PR que cambia un módulo, un puerto o un adaptador. Las decisiones detrás de él están en [`docs/adr/`](adr/README.md).

## Módulos, puertos y adaptadores

El dominio es puro: cada caso de uso recibe sus dependencias como puertos (`deps`) y devuelve un `Result`, nunca lanza errores de negocio. Los adaptadores viven en subcarpetas del módulo.

```mermaid
flowchart LR
  subgraph catalog["src/catalog · HU-01"]
    direction TB
    cs["createSubdivision"]
    cub["createUnitBatch"]
    auth["canManageSection<br/>canManageSubdivision"]
    norm["normalize*"]
    pc["SubdivisionRepository<br/>UnitRepository"]
    cs --> auth & norm & pc
    cub --> auth & norm & pc
  end

  subgraph accounts["src/accounts · HU-02"]
    direction TB
    ir["inviteResident"]
    email["normalizeEmail"]
    ir --> email
    pa["AccountRepository<br/>ActivationCodes<br/>InvitationSender"]
    ir --> pa
  end

  ir -. "escenarios 8 y 11: reutilizará canManage*" .-> auth

  subgraph adapters["Adaptadores"]
    direction TB
    imc["InMemoryCatalog"]
    ima["InMemoryAccounts<br/>FakeActivationCodes<br/>RecordingSender"]
    pg["Postgres / Supabase<br/>(S7)"]:::later
  end

  pc -. implementa .- imc
  pa -. implementa .- ima
  pc -. implementa .- pg
  pa -. implementa .- pg

  classDef later stroke-dasharray: 5 5
```

`inviteResident` normaliza el correo, rechaza los correos que ya tienen cuenta y solo envía el código después de guardar (escenarios 1, 4, 5 y 38 de HU-02). Todavía no comprueba rol, ámbito ni formato del correo: ningún escenario implementado lo pide aún (escenarios 8, 12 y 13 a 21). Cuando lo haga, reutilizará `canManageSubdivision` de `catalog`.

## Herramientas del harness (`tools/`)

`tools/` no es dominio: son piezas que amplían el harness del agente y viven fuera de `src/`. Comparten las reglas de calidad del dominio: `tsc` estricto, los mismos umbrales de cobertura y Stryker.

```mermaid
flowchart LR
  cc["Claude Code<br/>(host)"] -- "stdio · JSON-RPC<br/>.mcp.json" --> main
  subgraph si["tools/site-inspector · ADR-0005"]
    direction TB
    main["main.ts<br/>lee SITE_INSPECTOR_ROOT"]
    server["server.ts<br/>list_public_assets<br/>read_sitemap"]
    assets["assets.ts"]
    sitemap["sitemap.ts"]
    main --> server --> assets & sitemap
  end
  assets & sitemap -- "solo lectura,<br/>sin seguir symlinks" --> dist[("SITE_INSPECTOR_ROOT<br/>p. ej. arlequin-dev/dist")]
```

| Pieza | Qué hace | Cómo se prueba |
|---|---|---|
| `server.ts` | Registra las tools con `outputSchema` y separa un hallazgo (resultado normal) de un fallo de la herramienta (`isError`) | `server.test.ts`: un `Client` real por `InMemoryTransport` |
| `assets.ts`, `sitemap.ts` | Leen la raíz sin salir de ella y devuelven datos estructurados, nunca el contenido de los archivos | `list-public-assets.test.ts`, `read-sitemap.test.ts`, con sitios temporales |
| `main.ts` | Punto de entrada por stdio; los logs van a stderr | `main.test.ts` lanza el proceso real. Queda fuera de la cobertura y de Stryker porque v8 no ve el proceso hijo |

## Qué prueba cada nivel

```mermaid
flowchart TB
  e2e["E2E · Playwright<br/>(S8)"]:::later
  int["Integración real · Postgres con RLS<br/>(S7)"]:::later
  contract["Contrato · *.contract.ts<br/>el mismo comportamiento para cada adaptador"]
  acc["Aceptación · hu-NN.test.ts<br/>un test por escenario de la spec"]
  unit["Unidad · authorization, normalize"]
  e2e --- int --- contract --- acc --- unit

  specs["specs.test.ts<br/>specs ↔ tests"] -. vigila .-> acc
  stryker["Stryker · npm run mutation<br/>¿los tests comprueban algo?"] -. mide .-> unit & acc & contract

  classDef later stroke-dasharray: 5 5
```

| Nivel | Archivos | Qué demuestra |
|---|---|---|
| Unidad | `authorization.test.ts`, `normalize.test.ts` | Las funciones puras, sin el caso de uso que las tape |
| Aceptación | `hu-01.test.ts`, `hu-02.test.ts` | Cada escenario implementado de la spec, con su mismo nombre |
| Contrato | `catalog-repository.contract.ts`, `accounts-repository.contract.ts` | Que el doble se comporta como dice el puerto; en la S7, que Postgres también |
| Sincronía | `specs.test.ts` | Que specs y tests no se separan |

## Guardarraíles

| Dónde | Qué | ADR |
|---|---|---|
| `npm run check` | `tsc`, la suite completa y los umbrales de cobertura | [0001](adr/0001-vitest.md) |
| `npm run mutation` | Puntuación de mutantes; falla por debajo del 85 %. Clasificación: [`calidad/mutantes-s4.md`](calidad/mutantes-s4.md) | [0002](adr/0002-mutation-testing.md) |
| Revisión adversarial | Informe arbitrado de la S4: [`calidad/revision-adversarial-s4.md`](calidad/revision-adversarial-s4.md) | — |
| `.claude/hooks/` | Commit solo en verde; test antes que código; no debilitar tests | [0004](adr/0004-guardarrailes-tdd.md) |
| `.claude/settings.json` · `.mcp.json` | `site-inspector` se aprueba por persona; solo sus dos tools de lectura están en `allow` | [0005](adr/0005-mcp-site-inspector.md) |
