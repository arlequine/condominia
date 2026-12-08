import type { Actor } from "../../../catalog/types.ts";
import { toListParams } from "../../../dashboards/list-params.ts";
import type { ListParams, RawParams } from "../../../dashboards/list-params.ts";
import { pageOfActivity } from "../../../dashboards/postgres/dashboard-queries.ts";
import { transactAs } from "../../../web/database.ts";
import { DataTable } from "../data-table.tsx";
import { Guarded } from "../guarded.tsx";
import { activityColumns } from "./columns.ts";

export const metadata = { title: "Actividad · CondominIA" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = toListParams(await searchParams);
  return <Guarded path="/activity">{(actor) => <Activity actor={actor} params={params} />}</Guarded>;
}

async function Activity({ actor, params }: { actor: Actor; params: ListParams }) {
  return (
    <DataTable
      title="Actividad"
      path="/activity"
      q={params.q}
      searchLabel="Buscar por privada o correo"
      emptyMessage="Todavía no hay actividad"
      data={await pageOfActivity(transactAs(actor.id), params)}
      columns={activityColumns}
    />
  );
}
