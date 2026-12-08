// Server Component: a form with a Server Action needs no code of ours in the browser.
import { MoonIcon, SunIcon } from "lucide-react";
import { Button } from "../ui/button.tsx";
import { currentTheme } from "../web/theme.ts";
import type { Theme } from "../web/theme.ts";
import { changeThemeAction } from "./actions.ts";

export async function ThemeToggle() {
  const next: Theme = (await currentTheme()) === "dark" ? "light" : "dark";
  const label = next === "dark" ? "Cambiar a tema oscuro" : "Cambiar a tema claro";
  return (
    <form action={changeThemeAction}>
      <input type="hidden" name="theme" value={next} />
      <Button variant="ghost" size="icon" aria-label={label} title={label}>
        {next === "dark" ? <MoonIcon /> : <SunIcon />}
      </Button>
    </form>
  );
}
