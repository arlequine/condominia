import { canManageSection } from "../../../catalog/authorization.ts";
import { listSections } from "../../../catalog/postgres/catalog-queries.ts";
import type { Actor } from "../../../catalog/types.ts";
import { toListParams } from "../../../dashboards/list-params.ts";
import type { ListParams, RawParams } from "../../../dashboards/list-params.ts";
import { pageOfSubdivisions } from "../../../dashboards/postgres/dashboard-queries.ts";
import { transactAs } from "../../../web/database.ts";
import { DataTable } from "../data-table.tsx";
import { FormPanel } from "../form-panel.tsx";
import { Guarded } from "../guarded.tsx";
import { CreateSubdivisionForm } from "./create-subdivision-form.tsx";

export const metadata = { title: "Privadas · CondominIA" };

export default async function SubdivisionsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = toListParams(await searchParams);
  return <Guarded path="/subdivisions">{(actor) => <Subdivisions actor={actor} params={params} />}</Guarded>;
}

async function Subdivisions({ actor, params }: { actor: Actor; params: ListParams }) {
  const transact = transactAs(actor.id);
  const [data, sections] = await Promise.all([pageOfSubdivisions(transact, params), listSections(transact)]);
  // Seeing a section is not managing it. Only a hint for the form: createSubdivision checks it again.
  const manageable = sections
    .filter((section) => canManageSection(actor, section))
    .map(({ sectionId, name, residential }) => ({ id: sectionId, label: `${residential} / ${name}` }));

  return (
    <DataTable
      title="Privadas"
      path="/subdivisions"
      q={params.q}
      searchLabel="Buscar privada"
      emptyMessage="Todavía no hay privadas"
      data={data}
      columns={[
        { header: "Privada", cell: (row) => row.name },
        { header: "Sección", cell: (row) => `${row.residential} / ${row.section}` },
        { header: "Viviendas", cell: (row) => row.units },
      ]}
      action={
        manageable.length > 0 && (
          <FormPanel title="Nueva privada">
            <CreateSubdivisionForm sections={manageable} />
          </FormPanel>
        )
      }
    />
  );
}
