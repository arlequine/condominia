// Home: a different dashboard for each role.
import { DoorClosedIcon, FenceIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { UserId } from "../../catalog/types.ts";
import { countAll, pageOfActivity, pageOfSubdivisions, pageOfUnits } from "../../dashboards/postgres/dashboard-queries.ts";
import type { Counts } from "../../dashboards/types.ts";
import { Button } from "../../ui/button.tsx";
import { Card } from "../../ui/card.tsx";
import { transactAs } from "../../web/database.ts";
import { activityColumns } from "./activity/columns.ts";
import { RowsTable } from "./data-table.tsx";
import { Guarded } from "./guarded.tsx";

const FIRST_PAGE = { q: "", page: 1 };
const RECENT = 5;

const HOMES = { admin: AdminHome, guard: GuardHome, resident: ResidentHome };

export default function HomePage() {
  return (
    <Guarded path="/">
      {({ id, role }) => {
        const Home = HOMES[role];
        return (
          <div className="grid grid-cols-1 gap-4">
            <h1 className="text-2xl font-semibold">Inicio</h1>
            <Home userId={id} />
          </div>
        );
      }}
    </Guarded>
  );
}

async function AdminHome({ userId }: { userId: UserId }) {
  const transact = transactAs(userId);
  const [counts, activity] = await Promise.all([countAll(transact), pageOfActivity(transact, FIRST_PAGE)]);
  return (
    <>
      <Figures counts={counts}>
        <Figure icon={<UsersIcon />} label="Cuentas activas" value={counts.activeAccounts} />
      </Figures>
      <Panel title="Requiere tu atención">
        {counts.invitations === 0 ? (
          <Note>Nada pendiente</Note>
        ) : (
          <div className="flex items-center justify-between gap-2 px-4">
            <span>{counts.invitations === 1 ? "1 invitación sin activar" : `${counts.invitations} invitaciones sin activar`}</span>
            <Button asChild>
              <Link href="/accounts">Revisar</Link>
            </Button>
          </div>
        )}
      </Panel>
      <Panel title="Actividad reciente">
        {activity.total === 0 ? (
          <Note>Todavía no hay actividad</Note>
        ) : (
          <RowsTable label="Actividad reciente" columns={activityColumns} rows={activity.rows.slice(0, RECENT)} />
        )}
      </Panel>
    </>
  );
}

async function GuardHome({ userId }: { userId: UserId }) {
  const transact = transactAs(userId);
  const [counts, subdivisions] = await Promise.all([countAll(transact), pageOfSubdivisions(transact, FIRST_PAGE)]);
  return (
    <>
      <Figures counts={counts} />
      <Panel title="Privadas de tu sección">
        {subdivisions.total === 0 ? (
          <Note>Todavía no hay privadas</Note>
        ) : (
          <RowsTable
            label="Privadas de tu sección"
            rows={subdivisions.rows}
            columns={[
              { header: "Privada", cell: (row) => row.name },
              { header: "Viviendas", cell: (row) => row.units },
            ]}
          />
        )}
      </Panel>
    </>
  );
}

async function ResidentHome({ userId }: { userId: UserId }) {
  // A resident only sees their own unit (RNF-05, A-03).
  const { rows } = await pageOfUnits(transactAs(userId), FIRST_PAGE);
  return (
    <Panel title="Tu vivienda">
      {rows.map((unit) => (
        <div key={unit.id} className="px-4">
          <p className="text-2xl font-semibold">Vivienda {unit.label}</p>
          <p className="text-muted-foreground">
            {unit.subdivision}, sección {unit.section}
          </p>
        </div>
      ))}
    </Panel>
  );
}

function Figures({ counts, children }: { counts: Counts; children?: ReactNode }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Figure icon={<FenceIcon />} label="Privadas" value={counts.subdivisions} />
      <Figure icon={<DoorClosedIcon />} label="Viviendas" value={counts.units} />
      {children}
    </div>
  );
}

function Figure({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card className="flex-row items-center gap-4 p-4 [&_svg]:size-8 [&_svg]:text-primary">
      {icon}
      <p>
        <span className="block text-3xl font-semibold">{value}</span>
        <span className="text-sm text-muted-foreground">{label}</span>
      </p>
    </Card>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="gap-3 py-4">
      <h2 className="px-4 font-semibold">{title}</h2>
      {children}
    </Card>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="px-4 text-muted-foreground">{children}</p>;
}
