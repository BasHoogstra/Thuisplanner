/* Fase-afhankelijke acties (13 dec): een actie met status "geparkeerd" en een startvoorwaarde staat niet in je acties,
   maar ingeklapt onder "Later (met startvoorwaarde)"; het bord toont de huidige fase van het masterplan. Fictieve testset. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

test("geparkeerd met startvoorwaarde: niet in je acties, wel onder Later; terug zodra de regie hem opent", async ({ page }) => {
  const f = maakFixture();
  f.meta.stand.fase_masterplan = 2; f.meta.stand.fase_masterplan_naam = "Besloten bèta";
  f.wacht["kvk-test"] = { wat: "Inschrijven bij de KvK (test)", soort: "Actie Bas", status: "geparkeerd", prioriteit: 1, werkpakket: "TP-09",
    startvoorwaarde: "Na een geslaagde bèta met gezinnen", van: "Regie", bijgewerkt: new Date().toISOString() };
  const fouten = await openBord(page, { fixture: f });
  const titel = await page.locator("#dagtitel").textContent();
  await expect(page.locator('#p-vandaag [data-id="w:kvk-test"]')).toHaveCount(0);
  await expect(page.locator("#fasechip")).toHaveText("Fase 2 · Besloten bèta");
  const blok = page.locator("#later-blok");
  await expect(blok).toBeVisible();
  await expect(blok).not.toHaveAttribute("open", "");
  await expect(page.locator("#n-later")).toHaveText("1");
  await blok.locator("summary").click();
  const li = page.locator('#later [data-id="lt:kvk-test"]');
  await expect(li).toContainText("TP-09");
  await expect(li).toContainText("Start zodra: Na een geslaagde bèta met gezinnen");
  // startvoorwaarde gehaald: de regie zet de status op open en de actie verschijnt weer bij jou
  await page.evaluate(() => window.__zetDoc("wacht/kvk-test", { status: "open" }));
  await expect(page.locator('#p-vandaag [data-id="w:kvk-test"]').first()).toBeVisible();
  await expect(blok).toBeHidden();
  await expect(page.locator("#dagtitel")).not.toHaveText(titel);
  expect(fouten).toEqual([]);
});

test("zonder fase van de regie staat er geen fasenummer", async ({ page }) => {
  await openBord(page);
  await expect(page.locator("#fasechip")).toBeHidden();
  await expect(page.locator("#later-blok")).toBeHidden();
});
