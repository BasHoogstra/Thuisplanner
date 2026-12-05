/* Vereenvoudigd bord (3 dec): weinig tekst, één hoofdknop per kaart, overige acties achter ⋯, algemene
   waarschuwing één keer, details uitklapbaar, wat op anderen wacht apart. Fictieve testset. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

const LANG = "Een lange uitleg die veel meer zegt dan op een kaart past. ".repeat(6).trim();

function fixture() {
  const f = maakFixture();
  f.wacht["actie-instelling"].waarom = LANG;
  return f;
}

test.describe("vereenvoudigd bord", () => {
  test("per kaart hoogstens één hoofdknop; uitstellen en parkeren achter ⋯; Details klapt de rest uit", async ({ page }) => {
    const fouten = await openBord(page, { fixture: fixture() });
    const kaarten = page.locator("#aandacht > li.actie");
    const n = await kaarten.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) expect(await kaarten.nth(i).locator(".hoofdactie").count()).toBeLessThanOrEqual(1);
    const k = page.locator('#aandacht [data-id="w:actie-instelling"]');
    await expect(k.getByRole("button", { name: "Morgenochtend" })).toBeHidden();
    // ⋯ opent het menu; Esc en een klik ernaast sluiten het
    await k.getByLabel("Meer acties").click();
    await expect(k.getByRole("button", { name: "Morgenochtend" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(k.getByRole("button", { name: "Morgenochtend" })).toBeHidden();
    await k.getByLabel("Meer acties").click();
    await page.locator("#dagtitel").click();
    await expect(k.getByRole("button", { name: "Morgenochtend" })).toBeHidden();
    // lange uitleg: ingekort op de kaart, volledig onder Details
    const kort = await k.locator(".kortuitleg").textContent();
    expect(kort.length).toBeLessThan(LANG.length);
    expect(kort.endsWith("…")).toBe(true);
    await k.getByText("Details", { exact: true }).click();
    await expect(k.locator(".vak", { hasText: "Waarom" })).toContainText(LANG);
    expect(fouten).toEqual([]);
  });

  test("de algemene akkoordwaarschuwing staat één keer, niet op elke kaart", async ({ page }) => {
    await openBord(page);
    await expect(page.locator("#veilignoot")).toHaveCount(1);
    await expect(page.locator("#veilignoot")).toBeVisible();
    await expect(page.locator("#p-vandaag .actie .akkoordnoot")).toHaveCount(0);
  });

  test("wat op anderen wacht staat apart van jouw acties", async ({ page }) => {
    const f = maakFixture();
    f.wacht["actie-instelling"].stap = "uitvoering";
    f.wacht["actie-instelling"].loopt_tekst = "Bouwsessie A rolt het uit.";
    await openBord(page, { fixture: f });
    await expect(page.locator('#aandacht [data-id="w:actie-instelling"]')).toHaveCount(0);
    await expect(page.locator("#loopt-blok > summary")).toContainText("Wacht op anderen");
    await page.locator("#loopt-blok > summary").click();
    await expect(page.locator("#loopt")).toContainText("Bouwsessie A rolt het uit.");
    await expect(page.locator("#soorten")).toContainText("Wacht op anderen");
  });

  test("inbox: herkenbaar met telling, berichten kort; de rest onder Details", async ({ page }) => {
    await openBord(page);
    await expect(page.locator("#h-inbox")).toContainText("Inbox voor de regie");
    const eerste = page.locator("#inbox-lijst > li.bericht").first();
    await expect(eerste).toBeVisible();
    await expect(eerste.locator(".statuspad")).toBeHidden();
  });

  test("mobiel: eerst wat jouw aandacht vraagt, daarna de stand van de app", async ({ page }, info) => {
    test.skip(info.project.name !== "iphone", "alleen op de iPhone");
    await openBord(page);
    const y = async (sel) => (await page.locator(sel).boundingBox()).y;
    expect(await y(".dagstart")).toBeLessThan(await y("#sec-aandacht"));
    expect(await y("#sec-aandacht")).toBeLessThan(await y("#appstatus"));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});
