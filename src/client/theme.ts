// Light or dark, in a cookie: index.html reads it before painting anything. Without it, light (ADR-0030).
import { ref } from "vue";

export type Theme = "light" | "dark";

const ONE_YEAR = 60 * 60 * 24 * 365;

export const theme = ref<Theme>(document.documentElement.className === "dark" ? "dark" : "light");

export function changeTheme(chosen: Theme): void {
  theme.value = chosen;
  document.documentElement.className = chosen;
  document.cookie = `color-theme=${chosen}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}
