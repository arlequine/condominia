// specs/acceso.md
import { sql } from "./local.ts";
import { expect, logIn, PASSWORD, test } from "./test.ts";

test("Escenario 1: correo y contraseña correctos", async ({ page }) => {
  await logIn(page, " ANA@valle-real.example ");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
  await expect(page.getByText("Vivienda 1")).toBeVisible();
});

test("Escenario 2: faltan datos", async ({ page }) => {
  await logIn(page, "ana@valle-real.example", "");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Indica tu correo y tu contraseña");
});

test("Escenario 3: correo o contraseña incorrectos", async ({ page }) => {
  for (const [email, password] of [
    ["ana@valle-real.example", "incorrecta"],
    ["nadie@valle-real.example", PASSWORD],
  ] as const) {
    await logIn(page, email, password);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("El correo o la contraseña no son correctos");
    // consultas C-13: what was written stays, except the password.
    await expect(page.getByLabel("Correo")).toHaveValue(email);
    await expect(page.getByLabel("Contraseña")).toHaveValue("");
  }
});

test("Escenario 6: cuenta desactivada", async ({ as }) => {
  const page = await as("cira@lago-azul.example");
  await expect(page.getByText("Tu vivienda")).toBeVisible();

  await sql("update public.accounts set status = 'deactivated' where email = 'cira@lago-azul.example'");
  try {
    for (const path of ["/", "/subdivisions", "/units", "/accounts", "/activity"]) {
      await page.goto(path);
      await expect(page.locator("body")).toHaveText("Cuenta desactivadaCerrar sesión");
    }
  } finally {
    await sql("update public.accounts set status = 'active' where email = 'cira@lago-azul.example'");
  }
});

test("Escenario 8: sin sesión", async ({ page }) => {
  for (const path of ["/", "/subdivisions", "/units", "/accounts", "/activity"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL("/login");
  }
});

test("Escenario 9: cerrar sesión", async ({ page }) => {
  await logIn(page, "beto@valle-real.example");
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL("/login");
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});
