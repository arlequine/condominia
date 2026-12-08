// The only table: every list has the same search, pages and empty message. Server Component: what it shows
// depends on the address, so it needs no state in the browser.
import { SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { listHref } from "../../dashboards/list-params.ts";
import type { PagePath } from "../../dashboards/pages.ts";
import type { Paged } from "../../dashboards/types.ts";
import { Button } from "../../ui/button.tsx";
import { Card } from "../../ui/card.tsx";
import { Input } from "../../ui/input.tsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../ui/table.tsx";

export interface Column<Row> {
  header: string;
  cell: (row: Row) => ReactNode;
}

interface Props<Row> {
  title: string;
  path: PagePath;
  q: string;
  searchLabel: string;
  emptyMessage: string;
  columns: Column<Row>[];
  data: Paged<Row>;
  action?: ReactNode;
}

export function DataTable<Row extends { id: string }>({ title, path, q, searchLabel, emptyMessage, columns, data, action }: Props<Row>) {
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {action}
      </div>
      <Form action={path} role="search" className="flex max-w-md gap-2">
        {/* The key: going back changes `q`, and defaultValue alone would not follow. */}
        <Input key={q} type="search" name="q" defaultValue={q} aria-label={searchLabel} placeholder={searchLabel} maxLength={80} className="bg-card" />
        <Button variant="outline" size="icon" aria-label="Buscar">
          <SearchIcon />
        </Button>
      </Form>
      <Card className="gap-0 py-2">
        {data.rows.length === 0 ? (
          <p className="p-6 text-center text-muted-foreground">{q === "" ? emptyMessage : "Sin resultados"}</p>
        ) : (
          <RowsTable columns={columns} rows={data.rows} label={title} />
        )}
      </Card>
      <nav aria-label="Páginas" className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>
          {data.total} {data.total === 1 ? "resultado" : "resultados"} · Página {data.page} de {data.pages}
        </span>
        <span className="flex gap-2">
          {data.page > 1 && <PageLink href={listHref(path, { q, page: data.page - 1 })}>Anterior</PageLink>}
          {data.page < data.pages && <PageLink href={listHref(path, { q, page: data.page + 1 })}>Siguiente</PageLink>}
        </span>
      </nav>
    </div>
  );
}

/** Just the rows, for a dashboard. */
export function RowsTable<Row extends { id: string }>({ columns, rows, label }: { columns: Column<Row>[]; rows: Row[]; label: string }) {
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          {columns.map(({ header }) => (
            <TableHead key={header} className="px-4 text-muted-foreground">
              {header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            {columns.map(({ header, cell }) => (
              <TableCell key={header} className="px-4">
                {cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PageLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href}>{children}</Link>
    </Button>
  );
}
