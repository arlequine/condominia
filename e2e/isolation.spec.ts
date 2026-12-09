// Who sees what: specs/consultas.md (C-01 to C-03) and specs/rnf-05-aislamiento.md. A leak breaks nothing, so
// nobody would notice it: these look at all the browser receives, not only at what it shows.
import { expect, test } from "./test.ts";

const ALL = ["Inicio", "Asistente", "Privadas", "Viviendas", "Cuentas", "Actividad"];
const PATHS = { Asistente: "/assistant", Privadas: "/subdivisions", Viviendas: "/units", Cuentas: "/accounts", Actividad: "/activity" };

for (const { who, email, opens } of [
  { who: "la administración", email: "admin@valle-real.example", opens: ALL },
  { who: "un guardia", email: "gus@valle-real.example", opens: ["Inicio", "Asistente", "Privadas", "Viviendas"] },
  { who: "una residente", email: "ana@valle-real.example", opens: ["Inicio", "Asistente"] },
]) {
  test(`Escenarios 1 y 2: las pantallas de ${who}`, async ({ as }) => {
    const page = await as(email);
    await expect(page.getByRole("navigation", { name: "Menú principal" }).getByRole("link")).toHaveText(opens);

    for (const [name, path] of Object.entries(PATHS)) {
      const response = await page.goto(path);
      const received = await response!.text();
      if (opens.includes(name)) {
        await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
      } else {
        await expect(page.getByRole("main")).toHaveText("No tienes permiso");
        expect(received, `${path} manda datos a quien no debe verlos`).not.toMatch(/@valle-real\.example|Las Lomas/);
      }
    }
  });
}

for (const { email, others, own } of [
  { email: "admin@valle-real.example", own: /Valle Real/, others: /lago-azul|Lago Azul|Los Álamos/ },
  { email: "admin@lago-azul.example", own: /Lago Azul/, others: /valle-real|Valle Real|Las Lomas|Los Sauces/ },
]) {
  test(`una residencial no recibe nada de la otra: ${email}`, async ({ as }) => {
    const page = await as(email);
    for (const path of ["/", "/subdivisions", "/units", "/accounts", "/activity"]) {
      const received = await (await page.goto(path))!.text();
      expect(received, path).toMatch(own);
      expect(received, path).not.toMatch(others);
    }
  });
}

test("Escenario 4: buscar no salta el aislamiento", async ({ as }) => {
  const page = await as("admin@valle-real.example");
  await page.goto("/subdivisions");
  await page.getByRole("searchbox").fill("ROBLES");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/subdivisions?q=ROBLES");
  await expect(page.locator("tbody tr")).toHaveText(["Los RoblesValle Real / Norte41"]);

  await page.goto("/accounts?q=lago-azul");
  await expect(page.getByText("Sin resultados")).toBeVisible();
});

test("una residente no recibe otras viviendas ni vecinos", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  const received = await (await page.goto("/"))!.text();
  expect(received).toContain("Los Robles");
  expect(received).not.toMatch(/Las Lomas|Los Sauces|beto@|eva@/);
});
