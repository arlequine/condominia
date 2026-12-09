// The assistant screen, without a model: LOCAL_ENV names one that does not exist (specs/asistente-reglamento.md).
import { expect, test } from "./test.ts";

test("el asistente está en el menú de cada rol y dice cuándo no está disponible", async ({ as }) => {
  for (const email of ["ana@valle-real.example", "gus@valle-real.example", "admin@valle-real.example"]) {
    const page = await as(email);
    await page.getByRole("link", { name: "Asistente" }).first().click();
    await expect(page.getByRole("heading", { name: "Asistente" })).toBeVisible();
  }
});

test("Escenario 11: sin modelo configurado, el asistente no está disponible", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  await page.goto("/assistant");
  await page.getByLabel("Tu pregunta").fill("¿Puedo tener un perro?");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("¿Puedo tener un perro?")).toBeVisible();
  await expect(page.getByText("El asistente no está disponible. Inténtalo de nuevo en unos minutos")).toBeVisible();
  await expect(page.getByLabel("Tu pregunta")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Preguntar" })).toBeEnabled();
});

test("Escenario 3: una pregunta vacía no llega al modelo", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  await page.goto("/assistant");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("Escribe tu pregunta")).toBeVisible();
});

test("sin sesión, la ruta no responde", async ({ request }) => {
  const response = await request.post("/api/assistant", { data: { question: "¿Perros?" }, maxRedirects: 0 });
  expect(response.headers()["content-type"] ?? "").not.toContain("ndjson");
});
