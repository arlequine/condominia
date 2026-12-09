import type { ActivityItem } from "../../../dashboards/types.ts";
import type { Column } from "../data-table.tsx";

const ACTIONS: Record<ActivityItem["action"], string> = {
  SUBDIVISION_CREATED: "Se creó la privada",
  UNIT_BATCH_CREATED: "Se agregaron viviendas",
  RULEBOOK_CREATED: "Se creó el reglamento",
  RULE_ARTICLE_PUBLISHED: "Se publicó el artículo",
  RULE_ARTICLE_EDITED: "Se editó el artículo",
  RULE_ARTICLE_WITHDRAWN: "Se retiró el artículo",
  ACCOUNT_INVITED: "Se invitó a la cuenta",
  ACCOUNT_ACTIVATED: "Se activó la cuenta",
  ACCOUNT_DEACTIVATED: "Se desactivó la cuenta",
};

// The time zone is fixed: the server may be in another one (specs/consultas.md, S-02).
const dateTime = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export const activityColumns: Column<ActivityItem>[] = [
  { header: "Acción", cell: ({ action, units }) => ACTIONS[action] + (units === null ? "" : ` (${units})`) },
  { header: "Sobre", cell: ({ subject }) => subject },
  { header: "Cuándo", cell: ({ occurredAt }) => dateTime.format(occurredAt) },
];
