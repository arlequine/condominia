// Client Component: Next.js requires it. Never shows the error itself: it could name tables or people.
"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";
import { Alert, AlertTitle } from "../ui/alert.tsx";
import { Button } from "../ui/button.tsx";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  // reset alone would paint the same failed answer again: refresh asks the server for another.
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    <div className="mx-auto grid max-w-md gap-4 p-4">
      <Alert variant="destructive">
        <AlertTitle className="line-clamp-none">No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos</AlertTitle>
      </Alert>
      <Button onClick={retry}>Reintentar</Button>
    </div>
  );
}
