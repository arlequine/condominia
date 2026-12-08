import { Skeleton } from "../../ui/skeleton.tsx";

export default function Loading() {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">Cargando…</span>
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-9 w-full max-w-md" />
      <Skeleton className="h-72" />
    </div>
  );
}
