// Server Component: reads Postgres as the current user, and the browser only gets the result.
import { canManageSection } from "../catalog/authorization.ts";
import { listSections, listSubdivisions } from "../catalog/postgres/catalog-queries.ts";
import type { Actor } from "../catalog/types.ts";
import { transactAs } from "../web/database.ts";
import { requireAccess } from "../web/session.ts";
import { logOutAction } from "./actions.ts";
import { CreateSubdivisionForm } from "./create-subdivision-form.tsx";

export default async function HomePage() {
  const access = await requireAccess();
  return (
    <>
      <h1>CondominIA</h1>
      {access.kind === "granted" && <Subdivisions actor={access.actor} />}
      {access.kind === "deactivated" && <p>Cuenta desactivada</p>}
      {access.kind === "none" && <p>Tu cuenta no tiene acceso a CondominIA</p>}
      <form action={logOutAction}>
        <button>Cerrar sesión</button>
      </form>
    </>
  );
}

async function Subdivisions({ actor }: { actor: Actor }) {
  const transact = transactAs(actor.id);
  const [subdivisions, sections] = await Promise.all([listSubdivisions(transact), listSections(transact)]);
  // Seeing a section is not managing it. Only a hint for the form: createSubdivision checks it again.
  const manageable = sections
    .filter((section) => canManageSection(actor, section))
    .map(({ sectionId, name, residential }) => ({ id: sectionId, label: `${residential} / ${name}` }));

  return (
    <>
      <h2>Privadas</h2>
      {subdivisions.length === 0 ? (
        <p>Todavía no hay privadas</p>
      ) : (
        <ul>
          {subdivisions.map(({ id, name, section, residential }) => (
            <li key={id}>
              {name} ({residential} / {section})
            </li>
          ))}
        </ul>
      )}
      {manageable.length > 0 && <CreateSubdivisionForm sections={manageable} />}
    </>
  );
}
