import type { AccountStatus } from "../../../accounts/types.ts";
import type { Actor } from "../../../catalog/types.ts";
import { toListParams } from "../../../dashboards/list-params.ts";
import type { ListParams, RawParams } from "../../../dashboards/list-params.ts";
import { pageOfAccounts } from "../../../dashboards/postgres/dashboard-queries.ts";
import { Badge } from "../../../ui/badge.tsx";
import { transactAs } from "../../../web/database.ts";
import { DataTable } from "../data-table.tsx";
import { Guarded } from "../guarded.tsx";

export const metadata = { title: "Cuentas · CondominIA" };

const ROLES = { resident: "Residente", guard: "Guardia" };

const STATUSES: Record<AccountStatus, { label: string; variant: "success" | "warning" | "secondary" }> = {
  active: { label: "Activa", variant: "success" },
  invited: { label: "Invitada", variant: "warning" },
  deactivated: { label: "Desactivada", variant: "secondary" },
};

export default async function AccountsPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = toListParams(await searchParams);
  return <Guarded path="/accounts">{(actor) => <Accounts actor={actor} params={params} />}</Guarded>;
}

async function Accounts({ actor, params }: { actor: Actor; params: ListParams }) {
  return (
    <DataTable
      title="Cuentas"
      path="/accounts"
      q={params.q}
      searchLabel="Buscar por correo"
      emptyMessage="Todavía no hay cuentas"
      data={await pageOfAccounts(transactAs(actor.id), params)}
      columns={[
        { header: "Correo", cell: (row) => row.email },
        { header: "Rol", cell: (row) => ROLES[row.role] },
        { header: "Lugar", cell: (row) => (row.unit === null ? `Sección ${row.section}` : `${row.subdivision}, vivienda ${row.unit}`) },
        { header: "Estado", cell: (row) => <Badge variant={STATUSES[row.status].variant}>{STATUSES[row.status].label}</Badge> },
      ]}
    />
  );
}
