/* 'Open chat ↗' op elke actie- en besluitkaart. Op de laptop een directe link naar de Claude-app;
   op de iPhone (geen Claude-app voor lokale sessies) een venster met een alternatief. Fictieve sessie-id's. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

const ID_REGIE = "local_00000000-0000-4000-8000-000000000001";
const ID_A = "local_00000000-0000-4000-8000-00000000000a";
const ID_B = "local_00000000-0000-4000-8000-00000000000b";
const LINK = (id) => "claude://claude.ai/epitaxy/" + id;

function chatFixture() {
  const f = maakFixture();
  const basis = { soort: "Actie Bas", status: "open", prioriteit: 1, bijgewerkt: new Date().toISOString() };
  f.wacht = {
    "met-link": { ...basis, wat: "Actie met chatlink", van: "Regie", sessie_link: LINK(ID_REGIE), sessie_id: ID_REGIE },
    "alleen-id": { ...basis, wat: "Actie met alleen een sessie-id", van: "Bouwsessie A", sessie_id: ID_A },
    "tegenstrijdig": { ...basis, wat: "Actie met tegenstrijdige link", van: "Bouwsessie A", sessie_link: LINK(ID_A), sessie_id: ID_B },
    "vreemde-link": { ...basis, wat: "Actie met vreemde link", van: "Bouwsessie B", sessie_link: "claude://claude.ai/epitaxy/local_niet-geldig" },
    "zonder": { ...basis, wat: "Actie zonder chat", van: "Bouwsessie B" },
    "besluit-web": { ...basis, soort: "Besluit", wat: "Besluit met weblink en chat", link: "https://github.com/", link_tekst: "Open PR", sessie_id: ID_A,
      keuzes: [{ label: "Ja", tekst: "Ja.", advies: true }] },
  };
  f.inbox = {};
  return f;
}
const kaart = (page, id) => page.locator(`#p-vandaag [data-id="w:${id}"]`).first();
const chat = (page, id) => kaart(page, id).locator(".ga.chat");

test.describe("Open chat", () => {
  test("elke kaart heeft de knop 'Open chat ↗'; de weblink blijft ernaast staan", async ({ page }) => {
    const fouten = await openBord(page, { fixture: chatFixture() });
    for (const id of ["met-link", "alleen-id", "tegenstrijdig", "vreemde-link", "zonder", "besluit-web"]) {
      await expect(chat(page, id)).toHaveText("Open chat ↗");
      await expect(chat(page, id)).toBeVisible();
    }
    // bij een besluit zijn de keuzes de hoofdactie; de weblink staat in het ⋯-menu
    await kaart(page, "besluit-web").getByLabel("Meer acties").click();
    await expect(kaart(page, "besluit-web").locator('.meermenu a[href="https://github.com/"]')).toBeVisible();
    await expect(page.locator("#p-vandaag")).not.toContainText("In de chat");
    // de naam van de sessie staat onder de knop, uit de sessielijst van de regie
    await expect(kaart(page, "met-link").locator(".chatnaam")).toHaveText("Regiesessie (test)");
    await expect(kaart(page, "alleen-id").locator(".chatnaam")).toHaveText("Bouwsessie A");
    expect(fouten).toEqual([]);
  });

  test("laptop: directe link naar de juiste sessie; bij twijfel geen link", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "alleen op de laptop");
    await openBord(page, { fixture: chatFixture() });
    await expect(chat(page, "met-link")).toHaveAttribute("href", LINK(ID_REGIE));
    await expect(chat(page, "alleen-id")).toHaveAttribute("href", LINK(ID_A));
    await expect(chat(page, "besluit-web")).toHaveAttribute("href", LINK(ID_A));
    // tegenstrijdige of ongeldige link: een knop (geen link) met een uitleg
    for (const id of ["tegenstrijdig", "vreemde-link", "zonder"]) expect(await chat(page, id).evaluate((x) => x.tagName)).toBe("BUTTON");
    await chat(page, "tegenstrijdig").click();
    await expect(page.locator("#chat")).toBeVisible();
    await expect(page.locator("#chat-lijf")).toContainText("klopt niet");
    await expect(page.locator("#chat-lijf a[href^='claude:']")).toHaveCount(0);
    await page.locator("#chat").getByRole("button", { name: "Sluiten" }).last().click();
    await expect(page.locator("#chat")).toBeHidden();
    await chat(page, "zonder").click();
    await expect(page.locator("#chat-lijf")).toContainText("nog geen chat gekoppeld");
  });

  test("iPhone: geen claude://-link maar een venster met vraag via het bord en kopieerbare link", async ({ page }, info) => {
    test.skip(info.project.name !== "iphone", "alleen op de iPhone");
    await openBord(page, { fixture: chatFixture() });
    await expect(page.locator("#p-vandaag a[href^='claude:']")).toHaveCount(0);
    await chat(page, "met-link").click();
    const v = page.locator("#chat");
    await expect(v).toBeVisible();
    await expect(v).toContainText("Regiesessie (test)");
    await expect(v).toContainText("op je laptop");
    await expect(v.getByRole("button", { name: "Kopieer chatlink voor de laptop" })).toBeVisible();
    // vraag stellen: de begeleider opent bij dezelfde actie, met 'Ik kom er niet uit'
    await v.getByRole("button", { name: "Stel je vraag via het bord" }).click();
    await expect(v).toBeHidden();
    await expect(page.locator("#gids")).toBeVisible();
    await expect(page.locator("#gids")).toContainText("Actie met chatlink");
    // geen horizontale scroll door de extra knop
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("bundel met dezelfde chat krijgt de knop; gemengde bundel niet", async ({ page }) => {
    const f = chatFixture();
    for (const id of ["alleen-id", "besluit-web"]) f.wacht[id].bundel = "Zelfde chat";
    f.wacht["zonder"].bundel = "Gemengd"; f.wacht["met-link"].bundel = "Gemengd";
    await openBord(page, { fixture: f });
    await expect(page.locator('#p-vandaag [data-id="bundel:Zelfde chat"] .ga.chat')).toHaveCount(1);
    await expect(page.locator('#p-vandaag [data-id="bundel:Gemengd"] .ga.chat')).toHaveCount(0);
  });
});

test("Open chat op de laptop: nieuw venster, link op het klembord, uitleg als de app niet opent", async ({ page, isMobile, context }) => {
  test.skip(!!isMobile, "alleen op de laptop");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openBord(page);
  const a = page.locator("#sec-aandacht a.chat").first();
  await expect(a).toHaveAttribute("target", "_blank");
  const href = await a.getAttribute("href");
  await a.evaluate((x) => { x.addEventListener("click", (e) => e.preventDefault()); });
  await a.click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(href);
  await expect(page.locator("#sec-aandacht .chathint").first()).toContainText("plak hem in de adresbalk");
});
