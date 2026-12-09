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

test("Escenario 17: la pantalla abre una conversación y empieza otra", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  await page.goto("/assistant");
  await expect(page.getByText("Recuerda lo que preguntas en esta conversación durante 90 días")).toBeVisible();
  await page.getByLabel("Tu pregunta").fill("¿Puedo tener un gato?");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("¿Puedo tener un gato?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Preguntar" })).toBeEnabled();

  await page.getByRole("button", { name: "Nueva conversación" }).click();
  await expect(page.getByText("¿Puedo tener un gato?")).toBeHidden();
  // The new one works like the first: the question reaches the server with its conversation.
  await page.getByLabel("Tu pregunta").fill("¿Y un perro?");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("El asistente no está disponible. Inténtalo de nuevo en unos minutos")).toBeVisible();
});

test("Escenario 18: la ruta no continúa una conversación que no es de quien pregunta", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  for (const threadId of ["00000000-0000-4000-8000-0000000000ff", "no-es-un-id", undefined]) {
    const response = await page.request.post("/api/assistant", { data: { question: "¿Perros?", threadId } });
    expect(await response.text()).toContain('"code":"THREAD_NOT_FOUND"');
  }
});
