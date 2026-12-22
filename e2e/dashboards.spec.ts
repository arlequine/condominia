// specs/consultas.md: what each screen shows.
import { sql } from "./local.ts";
import { expect, received, test } from "./test.ts";

const ADMIN = "admin@valle-real.example";

test("Escenarios 3 y 12: Inicio de la administración", async ({ as }) => {
  const page = await as(ADMIN);
  const main = page.getByRole("main");
  await expect(main.locator("p", { hasText: "Privadas" })).toHaveText("3Privadas");
  await expect(main.locator("p", { hasText: "Viviendas" })).toHaveText("95Viviendas");
  await expect(main.locator("p", { hasText: "Cuentas activas" })).toHaveText("5Cuentas activas");
  await expect(main.locator("tbody tr")).toHaveCount(5);
  await expect(main.getByText("1 invitación sin activar")).toBeVisible();
  await main.getByRole("link", { name: "Revisar" }).click();
  await expect(page).toHaveURL("/accounts");

  const other = await as("admin@lago-azul.example");
  await expect(other.getByText("Nada pendiente")).toBeVisible();
});

test("Escenario 13: Inicio de guardia y de residente", async ({ as }) => {
  const guard = await as("gus@valle-real.example");
  await expect(guard.getByRole("main").locator("p", { hasText: "Viviendas" })).toHaveText("65Viviendas");
  await expect(guard.locator("tbody tr")).toHaveText(["Las Lomas24", "Los Robles41"]);

  const resident = await as("ana@valle-real.example");
  await expect(resident.getByRole("main")).toContainText("Vivienda 1Los Robles, sección Norte");
});

test("Escenario 5: las cuentas sin secretos", async ({ as }) => {
  const page = await as(ADMIN);
  const all = await received(page, "/accounts");
  expect(all).toContain("eva@valle-real.example");
  await expect(page.locator("thead th")).toHaveText(["Correo", "Rol", "Lugar", "Estado"]);
  await expect(page.locator("tbody tr")).toHaveCount(8);
  await expect(page.locator("tbody tr").filter({ hasText: "eva@" })).toHaveText("eva@valle-real.exampleResidenteLos Robles, vivienda 3Invitada");
  expect(all).not.toMatch(/code_?hash|code_?expires/i);
});

test("Escenario 6: actividad reciente primero", async ({ as }) => {
  const page = await as(ADMIN);
  await page.goto("/activity");
  await expect(page.locator("tbody tr").first()).toContainText("Se invitó a la cuentaeva@valle-real.example");
});

test("Escenario 7: páginas", async ({ as }) => {
  const page = await as(ADMIN);
  await page.goto("/units");
  const pages = page.getByRole("navigation", { name: "Páginas" });
  await expect(pages).toContainText("95 resultados · Página 1 de 5");
  await expect(pages.getByRole("link")).toHaveText(["Siguiente"]);
  await pages.getByRole("link", { name: "Siguiente" }).click();
  await expect(page).toHaveURL("/units?page=2");
  await expect(pages).toContainText("Página 2 de 5");

  for (const last of ["5", "99"]) {
    await page.goto(`/units?page=${last}`);
    await expect(page.locator("tbody tr")).toHaveCount(15);
    await expect(pages.getByRole("link")).toHaveText(["Anterior"]);
  }
  for (const wrong of ["-1", "hola"]) {
    await page.goto(`/units?page=${wrong}`);
    await expect(pages).toContainText("Página 1 de 5");
  }
});

test("Escenarios 8, 9 y 10: buscar", async ({ as }) => {
  const page = await as(ADMIN);
  await page.goto("/accounts?q=%25");
  await expect(page.getByText("Sin resultados")).toBeVisible();

  await page.goto("/subdivisions");
  const search = page.getByRole("searchbox", { name: "Buscar privada" });
  await search.fill("  robles  ");
  await search.press("Enter");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await search.fill("zzz");
  await search.press("Enter");
  await expect(page.getByText("Sin resultados")).toBeVisible();
  await page.goBack();
  await expect(page.locator("tbody tr")).toHaveCount(1);
});

test("Escenario 11: tabla vacía sin buscar", async ({ as }) => {
  const page = await as("robles@valle-real.example");
  const scopeOfRobles = "(select id from auth.users where email = 'robles@valle-real.example')";
  await sql(`with r as (insert into public.residentials (name) values ('Sin estrenar') returning id),
                  s as (insert into public.sections (residential_id, name, normalized_name) select id, 'Única', 'ÚNICA' from r returning id)
             update public.admin_scopes set subdivision_id = null, section_id = (select id from s) where user_id = ${scopeOfRobles}`);
  try {
    for (const [path, message] of [
      ["/subdivisions", "Todavía no hay privadas"],
      ["/units", "Todavía no hay viviendas"],
      ["/accounts", "Todavía no hay cuentas"],
      ["/activity", "Todavía no hay actividad"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByText(message)).toBeVisible();
    }
  } finally {
    await sql(`update public.admin_scopes set section_id = null,
                 subdivision_id = (select d.id from public.subdivisions d join public.sections s on s.id = d.section_id
                                   join public.residentials r on r.id = s.residential_id where r.name = 'Valle Real' and d.name = 'Los Robles')
               where user_id = ${scopeOfRobles}`);
  }
});

test("Escenario 17: los datos no llegan", async ({ as }) => {
  const page = await as(ADMIN);
  // The database answers, but with an error: stopping it would also break the other tests.
  await sql("alter table public.units rename to units_away");
  try {
    await page.goto("/units");
    await expect(page.getByText("No se pudieron cargar los datos. Inténtalo de nuevo en unos minutos")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("units");
  } finally {
    await sql("alter table public.units_away rename to units");
  }
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(20);
});

test("el tema se elige, se recuerda y no depende del sistema", async ({ as }) => {
  const page = await as(ADMIN, { colorScheme: "dark" });
  const background = () => page.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor);
  await expect(page.locator("html")).toHaveClass("light");
  const light = await background();
  await page.emulateMedia({ colorScheme: "light" });
  expect(await background(), "el tema claro cambia con el del sistema").toBe(light);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.getByRole("button", { name: "Cambiar a tema oscuro" }).click();
  await expect(page.locator("html")).toHaveClass("dark");
  await page.goto("/units");
  await expect(page.locator("html")).toHaveClass("dark");
  expect(await background()).not.toBe(light);
  await page.getByRole("button", { name: "Cambiar a tema claro" }).click();
  await expect(page.locator("html")).toHaveClass("light");
  await expect.poll(background).toBe(light);
});

test("en el teléfono nada se sale y el menú funciona", async ({ as }) => {
  const page = await as(ADMIN, { viewport: { width: 390, height: 760 } });
  for (const path of ["/", "/subdivisions", "/units", "/accounts", "/activity"]) {
    await page.goto(path);
    await expect(page.locator("tbody tr").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBe(0);
  }
  await page.getByRole("button", { name: "Abrir menú" }).click();
  const menu = page.getByRole("dialog", { name: "Menú" });
  await menu.getByRole("link", { name: "Privadas" }).click();
  await expect(page).toHaveURL("/subdivisions");
  await expect(menu).toBeHidden();
});
