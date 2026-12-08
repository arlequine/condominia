import { Building2Icon } from "lucide-react";
import { Card, CardContent, CardHeader } from "../../ui/card.tsx";
import { ThemeToggle } from "../theme-toggle.tsx";
import { LoginForm } from "./login-form.tsx";

export default function LoginPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex justify-end p-2">
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-4 pb-16">
        <p className="flex items-center justify-center gap-2 text-2xl font-semibold">
          <Building2Icon className="size-7 text-primary" aria-hidden="true" />
          CondominIA
        </p>
        <Card>
          <CardHeader>
            <h1 className="text-lg font-semibold">Iniciar sesión</h1>
          </CardHeader>
          <CardContent>
            <LoginForm />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
