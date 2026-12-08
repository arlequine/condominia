import { listSubdivisions } from "../../../catalog/postgres/catalog-queries.ts";
import type { Actor } from "../../../catalog/types.ts";
import { toListParams } from "../../../dashboards/list-params.ts";
import type { ListParams, RawParams } from "../../../dashboards/list-params.ts";
import { pageOfUnits } from "../../../dashboards/postgres/dashboard-queries.ts";
import { transactAs } from "../../../web/database.ts";
import { DataTable } from "../data-table.tsx";
import { FormPanel } from "../form-panel.tsx";
import { Guarded } from "../guarded.tsx";
import { CreateUnitsForm } from "./create-units-form.tsx";

export const metadata = { title: "Viviendas · CondominIA" };

export default async function UnitsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = toListParams(await searchParams);
  return <Guarded path="/units">{(actor) => <Units actor={actor} params={params} />}</Guarded>;
}

async function Units({ actor, params }: { actor: Actor; params: ListParams }) {
  const transact = transactAs(actor.id);
  const [data, subdivisions] = await Promise.all([pageOfUnits(transact, params), listSubdivisions(transact)]);
  // An admin manages every subdivision they see (RNF-05, A-02). Only a hint: createUnitBatch checks it again.
  const manageable =
    actor.role === "admin"
      ? subdivisions.map(({ id, name, section, residential }) => ({ id, label: `${residential} / ${section} / ${name}` }))
      : [];

  return (
    <DataTable
      title="Viviendas"
      path="/units"
      q={params.q}
      searchLabel="Buscar vivienda"
      emptyMessage="Todavía no hay viviendas"
      data={data}
      columns={[
        { header: "Vivienda", cell: (row) => row.label },
        { header: "Privada", cell: (row) => row.subdivision },
        { header: "Sección", cell: (row) => row.section },
      ]}
      action={
        manageable.length > 0 && (
          <FormPanel title="Agregar viviendas">
            <CreateUnitsForm subdivisions={manageable} />
          </FormPanel>
        )
      }
    />
  );
}
