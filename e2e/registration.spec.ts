// HU-01 from the screens, and specs/consultas.md (C-12, C-13). In Lago Azul: other tests count what Valle Real has.
import type { Page } from "@playwright/test";
import { expect, test } from "./test.ts";

const ADMIN = "admin@lago-azul.example";

async function openPanel(page: Page, path: string, name: string) {
  await page.goto(path);
  await page.getByRole("button", { name }).click();
  return page.getByRole("dialog", { name });
}

test.describe("la administración da de alta", () => {
  // Each one builds on the one before.
  test.describe.configure({ mode: "serial" });

  test("una privada, que aparece en la tabla", async ({ as }) => {
    const page = await as(ADMIN);
    const panel = await openPanel(page, "/subdivisions", "Nueva privada");
    await panel.getByLabel("Nombre").fill("  Las Palmas ");
    await panel.getByRole("button", { name: "Crear" }).click();
    await expect(panel.getByRole("status")).toHaveText("Privada Las Palmas creada");
    await expect(panel.getByLabel("Nombre")).toHaveValue("");

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page.getByRole("button", { name: "Nueva privada" })).toBeFocused();
    await expect(page.locator("tbody tr").filter({ hasText: "Las Palmas" })).toHaveText("Las PalmasLago Azul / Norte0");
  });

  test("una privada repetida se rechaza y conserva lo escrito", async ({ as }) => {
    const page = await as(ADMIN);
    const panel = await openPanel(page, "/subdivisions", "Nueva privada");
    await panel.getByLabel("Nombre").fill("las palmas");
    await panel.getByRole("button", { name: "Crear" }).click();
    await expect(panel.getByRole("alert")).toHaveText("La privada Las Palmas ya existe en esta sección");
    await expect(panel.getByLabel("Nombre")).toHaveValue("las palmas");
  });

  test("sus viviendas, que se cuentan en todas partes", async ({ as }) => {
    const page = await as(ADMIN);
    const panel = await openPanel(page, "/units", "Agregar viviendas");
    await panel.getByLabel("Privada").selectOption("Lago Azul / Norte / Las Palmas");
    await panel.getByLabel("Viviendas", { exact: true }).fill("1\n\n2\n14-B\n");
    await panel.getByRole("button", { name: "Agregar" }).click();
    await expect(panel.getByRole("status")).toHaveText("3 viviendas agregadas");

    await page.goto("/units?q=14-b");
    await expect(page.locator("tbody tr")).toHaveText(["14-BLas PalmasNorte"]);
    await page.goto("/subdivisions?q=palmas");
    await expect(page.locator("tbody tr")).toHaveText(["Las PalmasLago Azul / Norte3"]);
    await page.goto("/activity");
    await expect(page.locator("tbody tr").nth(0)).toContainText("Se agregaron viviendas (3)Las Palmas");
    await expect(page.locator("tbody tr").nth(1)).toContainText("Se creó la privadaLas Palmas");
    await page.goto("/");
    await expect(page.getByRole("main").locator("p", { hasText: "Viviendas" })).toHaveText("39Viviendas");
  });

  test("Escenario 16: lote rechazado", async ({ as }) => {
    const page = await as("admin@valle-real.example");
    const panel = await openPanel(page, "/units", "Agregar viviendas");
    const labels = "1\n\n2\n3\n4\n5\n6\n7\n999";
    await panel.getByLabel("Privada").selectOption("Valle Real / Norte / Los Robles");
    await panel.getByLabel("Viviendas", { exact: true }).fill(labels);
    await panel.getByRole("button", { name: "Agregar" }).click();

    const errors = [1, 2, 3, 4, 5, 6, 7].map((n) => `La vivienda ${n} ya existe`).join("\n");
    await expect(panel.getByRole("alert")).toBeVisible();
    expect((await panel.getByRole("alert").innerText()).trim()).toBe(errors);
    await expect(panel.getByLabel("Viviendas", { exact: true })).toHaveValue(labels);
    await expect(panel.getByLabel("Privada").locator("option:checked")).toHaveText("Valle Real / Norte / Los Robles");

    // All or nothing (HU-01 R-05).
    await page.goto("/units?q=999");
    await expect(page.getByText("Sin resultados")).toBeVisible();
  });
});

test("Escenario 15: quién ve los formularios", async ({ as }) => {
  for (const [email, subdivision, units] of [
    ["admin@valle-real.example", 1, 1],
    ["robles@valle-real.example", 0, 1],
    ["gus@valle-real.example", 0, 0],
  ] as const) {
    const page = await as(email);
    await page.goto("/subdivisions");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Nueva privada" })).toHaveCount(subdivision);
    await page.goto("/units");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Agregar viviendas" })).toHaveCount(units);
  }
});
