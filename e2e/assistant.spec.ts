// The assistant screen, without a model: .dev.vars.e2e names one that does not exist (specs/asistente-reglamento.md).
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
  const response = await request.post("/v1/assistant/answers", { data: { question: "¿Perros?" }, maxRedirects: 0 });
  expect(response.headers()["content-type"] ?? "").not.toContain("ndjson");
});

test("Escenario 17: la pantalla abre una conversación y empieza otra", async ({ as }) => {
  const page = await as("ana@valle-real.example");
  await page.goto("/assistant");
  await expect(page.getByText("Recuerda lo que preguntas en esta conversación durante 90 días")).toBeVisible();
  await expect(page.getByText("No escribas nombres, teléfonos ni otros datos personales")).toBeVisible();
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
    const response = await page.request.post("/v1/assistant/answers", { data: { question: "¿Perros?", threadId } });
    expect(await response.text()).toContain('"code":"THREAD_NOT_FOUND"');
  }
});

// Without a model the assistant never pauses: the route answers as it would. What it does with the decisions:
// src/assistant/approvals.test.ts and its integration test.
test("Escenarios 22 y 27: la pantalla pregunta por cada retiro y envía las decisiones juntas", async ({ as }) => {
  const page = await as("admin@valle-real.example");
  const sent: unknown[] = [];
  const approval = (id: string, title: string) => ({ id, articleId: `a-${id}`, title, rulebook: "Interno", subdivision: "Los Robles" });
  await page.route("/v1/assistant/answers", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    const events =
      "decisions" in body
        ? [
            { type: "text", text: "Retiré Drones" },
            { type: "done", sources: [] },
          ]
        : [{ type: "approval", approvals: [approval("1", "Drones"), approval("2", "Ruido")] }];
    await route.fulfill({ contentType: "application/x-ndjson", body: events.map((event) => `${JSON.stringify(event)}\n`).join("") });
  });
  await page.goto("/assistant");
  await page.getByLabel("Tu pregunta").fill("Retira drones y ruido");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("¿Retirar Drones (Interno, Los Robles)?")).toBeVisible();
  await expect(page.getByText("¿Retirar Ruido (Interno, Los Robles)?")).toBeVisible();
  // While waiting for the person, another question can still be asked (B-18).
  await expect(page.getByRole("button", { name: "Preguntar" })).toBeEnabled();

  await page.getByRole("button", { name: "Aprobar" }).first().click();
  // Nothing is sent until each one is decided.
  expect(sent).toHaveLength(1);
  await page.getByRole("button", { name: "Rechazar" }).click();
  await expect(page.getByText("Retiré Drones")).toBeVisible();
  expect(sent[1]).toEqual({
    threadId: (sent[0] as { threadId: string }).threadId,
    decisions: [
      { id: "1", approve: true },
      { id: "2", approve: false },
    ],
  });
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
});

test("Escenario 24: preguntar con un retiro pendiente lo rechaza en la pantalla", async ({ as }) => {
  const page = await as("admin@valle-real.example");
  await page.route("/v1/assistant/answers", async (route) => {
    const body = route.request().postDataJSON() as { question: string };
    const events =
      body.question === "Retira drones"
        ? [{ type: "approval", approvals: [{ id: "1", articleId: "a", title: "Drones", rulebook: "Interno", subdivision: "Los Robles" }] }]
        : [
            { type: "text", text: "No lo retiré" },
            { type: "done", sources: [] },
          ];
    await route.fulfill({ contentType: "application/x-ndjson", body: events.map((event) => `${JSON.stringify(event)}\n`).join("") });
  });
  await page.goto("/assistant");
  await page.getByLabel("Tu pregunta").fill("Retira drones");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByRole("button", { name: "Aprobar" })).toBeVisible();
  await page.getByLabel("Tu pregunta").fill("Sí, apruébalo");
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByText("La administración no aprobó retirar el artículo")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
});
