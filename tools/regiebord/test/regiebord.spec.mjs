import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { maakFixture } from "./fixture.mjs";

const map = path.dirname(fileURLToPath(import.meta.url));
const PAGINA = readFileSync(path.join(map, "..", "regiebord.html"), "utf8");
const MOCK = readFileSync(path.join(map, "mock-claude.js"), "utf8");
/* Zoals de Artifact-omgeving de pagina publiceert: een vaste kop met een kleine reset, daarna de pagina in <body>. */
const DOCUMENT = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;box-sizing:border-box}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>${PAGINA}</body></html>`;
const ADRES = "https://regiebord.test/";

/** Opent het bord met een (fictieve of eigen) gegevensset; externe verzoeken (lettertypen) worden geblokkeerd. */
export async function openBord(page, { fixture = maakFixture(), opties = {}, hash = "" } = {}) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(ADRES)) return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: DOCUMENT });
    return route.abort();
  });
  await page.addInitScript(([f, o]) => { window.__REGIE_FIXTURE = f; window.__REGIE_OPTIES = o; }, [fixture, opties]);
  await page.addInitScript(MOCK);
  const fouten = [];
  page.on("pageerror", (e) => fouten.push(e.message));
  await page.goto(ADRES + hash);
  return fouten;
}
const writes = (page) => page.evaluate(() => window.__writes);

test.describe("regiebord", () => {
  test("dagstart toont echte tellingen en geen fouten", async ({ page }) => {
    const fouten = await openBord(page);
    await expect(page.locator("#dagtitel")).toHaveText("5 acties wachten op jou");
    await expect(page.locator("#start-tel")).toHaveText("5");
    await expect(page.locator("#dagzin")).toContainText("Testsamenvatting");
    await expect(page.locator("#opgehaald")).toContainText("Live");
    await expect(page.locator("#regie-actief")).toContainText("Regie actief");
    // vier soorten werk: jouw acties, loopt zelfstandig, blokkades, vandaag afgerond
    const soorten = page.locator("#soorten .soort .n");
    await expect(soorten).toHaveText(["5", "3", "1", "1"]);
    // hoogstens drie acties bovenaan, urgentste eerst
    await expect(page.locator("#aandacht > li")).toHaveCount(3);
    await expect(page.locator("#aandacht > li").first()).toContainText("Kleurkeuze voor de knop");
    // bevoegdheidsniveau: een akkoord is altijd jouw besluit
    await expect(page.locator('#aandacht [data-id="w:akkoord-merge"] .pil.n-mens')).toHaveText("Jouw besluit");
    await expect(page.locator('#aandacht [data-id="w:besluit-kleur"] .pil.n-een_klik')).toHaveText("Eén klik");
    expect(fouten).toEqual([]);
  });

  test("risicoradar, projecten, kosten en snelkoppelingen tonen alleen echte bronnen", async ({ page }) => {
    await openBord(page);
    await expect(page.locator("#radar")).toContainText("Kleurkeuze voor de knop");
    await expect(page.locator("#radar")).toContainText("Testmijlpaal");
    await expect(page.locator("#radar")).toContainText("Oude stap (test)");
    await expect(page.locator("#projecten")).toContainText("Regiebord");
    await expect(page.locator("#kosten")).toContainText("Databaseabonnement");
    await expect(page.locator("#kosten")).toContainText("Niet beschikbaar");
    await expect(page.locator('#snelkoppelingen a[href="https://github.com/BasHoogstra/Thuisplanner/pulls"]')).toBeVisible();
    for (const href of await page.locator("#snelkoppelingen a").evaluateAll((a) => a.map((x) => x.getAttribute("href"))))
      expect(href).toMatch(/^(https:|claude:)/);
  });

  test("Start mijn acties: één voor één, antwoord gaat naar de database", async ({ page }) => {
    await openBord(page);
    // desktop: de grote knop in de dagstart; iPhone: de compacte knop in de kop
    await page.locator("#startknop:visible, #startknop-mobiel:visible").first().click();
    const venster = page.locator("#focus");
    await expect(venster).toBeVisible();
    await expect(page.locator("#focus-teller")).toHaveText("1 van 5");
    await venster.getByRole("button", { name: /Groen/ }).click();
    await expect.poll(async () => (await writes(page)).find((w) => w.pad === "wacht/besluit-kleur")?.data.antwoord).toBe("Groen, zoals geadviseerd.");
    // het beantwoorde besluit verdwijnt; de volgende staat klaar
    await expect(page.locator("#focus-teller")).toContainText("1 van 4");
    await expect(page.locator("#focus-teller")).toContainText("1 afgehandeld");
    await page.locator("#focus-later").click();
    await expect(page.locator("#focus-teller")).toContainText("2 van 4");
    await page.keyboard.press("Escape");
    await expect(venster).toBeHidden();
  });

  test("Gedaan meldt een actie en is ongedaan te maken", async ({ page }) => {
    await openBord(page);
    const rij = page.locator('#aandacht [data-id="w:actie-instelling"]');
    await rij.getByRole("button", { name: "Gedaan" }).click();
    await expect.poll(async () => (await writes(page)).some((w) => w.pad === "wacht/actie-instelling" && w.data.gemeld_gereed === true)).toBe(true);
    await expect(page.locator("#controle-blok")).toBeVisible();
    await page.locator("#toast-knop").click();
    await expect.poll(async () => (await writes(page)).some((w) => w.pad === "wacht/actie-instelling" && w.data.gemeld_gereed === false)).toBe(true);
  });

  test("inbox: bericht met soort gaat als 'verzonden' naar de regie", async ({ page }) => {
    await openBord(page);
    await page.locator("#inbox-tekst").fill("Testopdracht: maak de lijst korter");
    await page.locator("#soortchips").getByRole("button", { name: "Bug" }).click();
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("Verzonden");
    const w = (await writes(page)).find((x) => x.pad.startsWith("inbox/"));
    expect(w.data).toMatchObject({ tekst: "Testopdracht: maak de lijst korter", soort: "bug", status: "nieuw" });
    await expect(page.locator("#inbox-lijst")).toContainText("Testopdracht");
    // dubbel versturen wordt tegengehouden
    await page.locator("#inbox-tekst").fill("Testopdracht: maak de lijst korter");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("staat al in de inbox");
  });

  test("nieuw werkpakket gaat als inbox-opdracht met soort werkpakket", async ({ page }) => {
    await openBord(page);
    await page.locator("#nieuwknop").click();
    await page.locator("#wp-titel").fill("Gedeelde lijst (test)");
    await page.locator("#wp-doel").fill("Samen boodschappen bijhouden");
    await page.locator("#wp-criteria").fill("Werkt op staging");
    await page.getByLabel(/Onderzoek en advies/).check();
    await page.locator("#nieuw-verstuur").click();
    await expect(page.locator("#nieuw")).toBeHidden();
    const w = (await writes(page)).find((x) => x.pad.startsWith("inbox/"));
    expect(w.data).toMatchObject({ soort: "werkpakket", status: "nieuw", project: "Thuisplanner", werkpakket: { titel: "Gedeelde lijst (test)", modus: "onderzoek" } });
    expect(w.data.tekst).toContain("NIEUW WERKPAKKET: Gedeelde lijst (test)");
  });

  test("zoeken vindt een besluit en springt naar de beslissingshistorie", async ({ page }) => {
    await openBord(page);
    await page.keyboard.press("/");
    await expect(page.locator("#zoek")).toBeVisible();
    await page.locator("#zoekveld").fill("testscherm");
    await expect(page.locator("#zoekres")).toContainText("Besluiten (1)");
    await page.keyboard.press("Enter");
    await expect(page.locator("#p-historie")).toBeVisible();
    await expect(page.locator('#p-historie [data-id="b:oud-besluit"]')).toBeInViewport();
  });

  test("zelfstandig doorwerken schrijft alleen een vlag en wacht op de regie", async ({ page }) => {
    await openBord(page);
    await page.locator("#autonoom").click();
    await expect(page.locator("#autonoom")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("#autonoom-stand")).toContainText("wacht op bevestiging");
    const w = (await writes(page)).find((x) => x.pad === "meta/autonoom");
    expect(Object.keys(w.data).sort()).toEqual(["aan", "gezet_op"]);
  });

  test("projectfilter: Regiebord toont alleen regiebordwerk", async ({ page }) => {
    await openBord(page);
    // projectknoppen tonen het aantal open acties; Regiebord heeft er geen
    await expect(page.locator('#projectchips [data-project="Thuisplanner"] .tel')).toHaveText("5");
    await expect(page.locator('#projectchips [data-project="Regiebord"] .tel')).toHaveCount(0);
    await page.locator('#projectchips [data-project="Regiebord"]').click();
    await expect(page.locator('#projectchips [data-project="Regiebord"]')).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#dagtitel")).toHaveText("Je hoeft nu niets te doen");
    await page.locator("#t-werk").click();
    await expect(page.locator("#sporen .spoorkaart")).toHaveCount(1);
    await expect(page.locator("#regiebord-pak > li")).toHaveCount(2);
  });

  test("regietijd wordt gemeten bij actief gebruik en per apparaat opgeslagen", async ({ page }) => {
    await page.clock.install();
    await openBord(page);
    await expect(page.locator("#regietijd")).toContainText("min vandaag");
    for (let i = 0; i < 4; i++) { await page.mouse.click(5, 5); await page.clock.runFor(20000); }
    await page.clock.runFor(60000);
    // 4×20 s met aanraking, daarna nog 90 s "actief" en dan niets meer: ±140 s, nooit de volle 140+60
    await expect.poll(async () => (await writes(page)).findLast((w) => w.pad.startsWith("regietijd/"))?.data.seconden ?? 0).toBeGreaterThan(100);
    const w = (await writes(page)).findLast((x) => x.pad.startsWith("regietijd/"));
    expect(w.data.seconden).toBeLessThanOrEqual(175);
    expect(w.data.dag).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await expect(page.locator("#regietijd .getal")).toContainText(/^\d+ /);
  });

  test("een akkoord met keuzes blijft jouw besluit zonder antwoordknoppen", async ({ page }) => {
    await openBord(page);
    await page.locator("#todo").getByText("Uitrol naar productie").scrollIntoViewIfNeeded();
    const rij = page.locator('#todo [data-id="w:akkoord-keuzes"]');
    await expect(rij.locator(".pil.n-mens")).toHaveText("Jouw besluit");
    await expect(rij.locator(".keuze")).toHaveCount(0);
    await expect(rij.locator(".akkoordnoot")).toContainText("in de chat van de sessie of op GitHub");
  });

  test("intrekken weigert als de regie het antwoord al doorstuurde", async ({ page }) => {
    await openBord(page);
    await page.locator('#aandacht [data-id="w:besluit-kleur"]').getByRole("button", { name: /Blauw/ }).click();
    await expect(page.locator("#loopt-blok")).toBeVisible();
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { antwoord_verwerkt: true }));
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { antwoord_verwerkt: true }));
    // de regie heeft het verwerkt: de pagina mag het antwoord niet meer wissen
    await page.locator("#toast-knop").click();
    await expect(page.locator("#toast-tekst")).toContainText("al doorgestuurd");
    expect((await writes(page)).some((w) => w.pad === "wacht/besluit-kleur" && w.data.antwoord === null)).toBe(false);
  });

  test("een half getypt antwoord blijft staan als de gegevens verversen", async ({ page }) => {
    await openBord(page);
    const veld = page.locator('#aandacht [data-id="w:besluit-kleur"] textarea.antwoordtekst');
    await veld.fill("Paars, graag");
    await veld.blur();
    await page.evaluate(() => window.__zetDoc("meta/stand", { dag_samenvatting: "Nieuwe samenvatting" }));
    await page.waitForTimeout(200);
    await expect(page.locator('#aandacht [data-id="w:besluit-kleur"] textarea.antwoordtekst')).toHaveValue("Paars, graag");
    // na versturen wordt het bord weer bijgewerkt
    await page.locator('#aandacht [data-id="w:besluit-kleur"]').getByRole("button", { name: "Verstuur" }).click();
    await expect(page.locator("#dagzin")).toHaveText("Nieuwe samenvatting");
  });

  test("snel twee keer versturen geeft één inboxbericht", async ({ page }, info) => {
    test.skip(info.project.name === "iphone", "op de iPhone verstuurt Enter niet");
    await openBord(page);
    await page.locator("#inbox-tekst").fill("Dubbel-test");
    await page.locator("#inbox-tekst").press("Enter");
    await page.locator("#inbox-tekst").fill("Dubbel-test");
    await page.locator("#inbox-tekst").press("Enter");
    await page.waitForTimeout(200);
    expect((await writes(page)).filter((w) => w.pad.startsWith("inbox/")).length).toBe(1);
  });

  test("vensters maken de pagina erachter onbereikbaar en geven de focus terug", async ({ page }) => {
    await openBord(page);
    await page.locator("#zoekknop").click();
    await expect(page.locator(".wrap")).toHaveJSProperty("inert", true);
    await page.keyboard.press("Escape");
    await expect(page.locator(".wrap")).toHaveJSProperty("inert", false);
    await expect(page.locator("#zoekknop")).toBeFocused();
  });

  test("parkeren tot morgen haalt een actie uit de lijst en zet hem bij Geparkeerd", async ({ page }) => {
    await openBord(page);
    const rij = page.locator('#aandacht [data-id="w:actie-instelling"]');
    await rij.getByRole("button", { name: "Parkeer" }).click();
    await expect(page.locator("#parkeer")).toBeVisible();
    await page.locator("#parkeer").getByRole("button", { name: "Tot morgen" }).click();
    await expect(page.locator("#parkeer")).toBeHidden();
    await expect.poll(async () => (await writes(page)).find((w) => w.pad === "wacht/actie-instelling")?.data.geparkeerd_tot ?? null).not.toBeNull();
    await expect(page.locator("#start-tel")).toHaveText("4");
    await expect(page.locator("#geparkeerd-blok")).toBeVisible();
    // een geparkeerd akkoord blijft een akkoord: parkeren schrijft geen antwoord
    expect((await writes(page)).every((w) => w.data?.antwoord === undefined)).toBe(true);
    await page.locator("#geparkeerd-blok > summary").click();
    await page.locator("#geparkeerd").getByRole("button", { name: "Nu oppakken" }).click();
    await expect(page.locator("#start-tel")).toHaveText("5");
  });

  test("parkeren tot een mijlpaal en tot een afhankelijkheid", async ({ page }) => {
    await openBord(page);
    // tot een mijlpaal: krijgt de mijlpaaldatum, zodat het vanzelf terugkomt
    await page.locator('#aandacht [data-id="w:actie-instelling"]').getByRole("button", { name: "Parkeer" }).click();
    await page.locator("#parkeer").getByRole("button", { name: /Testmijlpaal/ }).click();
    await expect.poll(async () => (await writes(page)).findLast((w) => w.pad === "wacht/actie-instelling")?.data.geparkeerd_tot_voorwaarde).toBe("mijlpaal Testmijlpaal");
    expect((await writes(page)).findLast((w) => w.pad === "wacht/actie-instelling").data.geparkeerd_tot).toBeTruthy();
    // tot een afhankelijkheid: alleen de voorwaarde; de regie zet het terug
    await page.locator('#aandacht [data-id="w:akkoord-merge"]').getByRole("button", { name: "Parkeer" }).click();
    await page.locator("#parkeer-af").fill("#2 is gemerged");
    await page.locator("#parkeer").getByRole("button", { name: "Parkeer", exact: true }).click();
    await expect.poll(async () => (await writes(page)).findLast((w) => w.pad === "wacht/akkoord-merge")?.data.geparkeerd_tot_voorwaarde).toBe("#2 is gemerged");
    await expect(page.locator("#start-tel")).toHaveText("3");
    // de regie geeft het vrij: dan staat het weer in de lijst
    await page.evaluate(() => window.__zetDoc("wacht/akkoord-merge", { geparkeerd_vrij: true }));
    await expect(page.locator("#start-tel")).toHaveText("4");
  });

  test("Codex-review: alleen het bovenste venster is bedienbaar en meldingen blijven bereikbaar", async ({ page }) => {
    await openBord(page);
    // parkeren vanuit Start mijn acties: het actievenster eronder is inert
    await page.locator("#startknop:visible, #startknop-mobiel:visible").first().click();
    await page.locator("#focus").getByRole("button", { name: "Parkeer" }).click();
    await expect(page.locator("#focus")).toHaveJSProperty("inert", true);
    await expect(page.locator("#parkeer")).toHaveJSProperty("inert", false);
    await page.keyboard.press("Escape");
    await expect(page.locator("#parkeer")).toBeHidden();
    await expect(page.locator("#focus")).toHaveJSProperty("inert", false);
    await page.keyboard.press("Escape");
    // vaak openen en sluiten: de stapeling loopt niet op tot boven de meldingen
    for (let i = 0; i < 12; i++) { await page.locator("#zoekknop").click(); await page.keyboard.press("Escape"); }
    await page.locator("#startknop:visible, #startknop-mobiel:visible").first().click();
    const z = await page.locator("#focus").evaluate((e) => Number(getComputedStyle(e).zIndex));
    const t = await page.locator("#toast").evaluate((e) => Number(getComputedStyle(e).zIndex));
    expect(z).toBeLessThan(t);
  });

  test("Codex-review: projectknop houdt de toetsenbordfocus na kiezen", async ({ page }) => {
    await openBord(page);
    await page.locator('#projectchips [data-project="Regiebord"]').focus();
    await page.keyboard.press("Enter");
    await expect(page.locator('#projectchips [data-project="Regiebord"]')).toBeFocused();
  });

  test("antwoordfunctie: niet-eigenaar krijgt vooraf uitleg en de knop is uit", async ({ page }) => {
    await openBord(page, { opties: { eigenaar: false, schrijfFout: "invalid_argument" } });
    await expect(page.locator("#schrijfrecht")).toBeVisible();
    await expect(page.locator("#inbox-verstuur")).toBeDisabled();
  });

  test("antwoordfunctie: weigering noemt oorzaak en code, tekst blijft staan", async ({ page }) => {
    await openBord(page, { opties: { schrijfFout: "invalid_argument" } });
    await page.evaluate(() => { EIGENAAR = null; });
    await page.locator("#inbox-tekst").fill("Geweigerd bericht");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("niet als eigenaar");
    await expect(page.locator("#inbox-status")).toContainText("invalid_argument");
    await expect(page.locator("#inbox-tekst")).toHaveValue("Geweigerd bericht");
    // antwoordknop: zelfde uitleg
    await page.locator('#aandacht [data-id="w:besluit-kleur"] .keuze').first().click();
    await expect(page.locator("#toast-tekst")).toContainText("invalid_argument");
  });

  test("antwoordfunctie: tijdelijke storing wordt één keer automatisch herhaald, zonder dubbel", async ({ page }) => {
    await openBord(page, { opties: { eenmaalFout: "unavailable" } });
    await page.locator("#inbox-tekst").fill("Storing-test");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("opgeslagen", { timeout: 5000 });
    expect((await writes(page)).filter((w) => w.pad.startsWith("inbox/") && w.op === "set").length).toBe(1);
  });

  test("antwoordfunctie: na een mislukte poging schrijft opnieuw proberen hetzelfde document", async ({ page }) => {
    await openBord(page, { opties: { eenmaalFout: "revoked" } });
    await page.locator("#inbox-tekst").fill("Herhaal-test");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("Herlaad");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("opgeslagen");
    const paden = new Set((await writes(page)).filter((w) => w.pad.startsWith("inbox/")).map((w) => w.pad));
    expect(paden.size).toBe(1);
  });

  test("ontwerp v4: snelmenu, sneltoetsen, rustmodus en logboek", async ({ page }, info) => {
    await openBord(page);
    // snelmenu toont acties; "Nieuw werkpakket" opent het venster
    await page.keyboard.press("Control+k");
    await expect(page.locator("#zoekres")).toContainText("Start mijn acties");
    await page.locator("#zoekveld").fill("nieuw werk");
    await page.locator("#zoekres button", { hasText: "Nieuw werkpakket" }).click();
    await expect(page.locator("#nieuw")).toBeVisible();
    await page.keyboard.press("Escape");
    // sneltoets 4 = Planning, met het blok 'Altijd jouw akkoord'
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("4");
    await expect(page.locator("#p-planning")).toBeVisible();
    await expect(page.locator("#p-planning")).toContainText("Altijd jouw akkoord");
    await page.keyboard.press("1");
    // logboek 24 uur klapt uit op de dagstart
    await page.locator("#inzichten .inzicht").first().click();
    await expect(page.locator("#logboek")).toBeVisible();
    await expect(page.locator("#logboek")).toContainText("PR #1 gemerged (test)");
    // lopende taken op het overzicht
    await expect(page.locator("#lopend-kort")).toContainText("Formulier (test)");
    if (info.project.name === "desktop") {
      await page.locator("#rustknop").click();
      await expect(page.locator(".zijkolom")).toBeHidden();
      await page.locator("#rustknop").click();
      await expect(page.locator(".zijkolom")).toBeVisible();
    }
  });

  test("ontwerp v4: Enter kiest alleen het advies bij een één-klik-besluit, nooit bij een akkoord", async ({ page }, info) => {
    test.skip(info.project.name === "iphone", "sneltoetsen zijn voor het toetsenbord");
    await openBord(page);
    await page.locator("#startknop").click();
    await expect(page.locator("#focus-teller")).toHaveText("1 van 5");
    await page.locator("#focus-lijf").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Enter");
    await expect.poll(async () => (await writes(page)).find((w) => w.pad === "wacht/besluit-kleur")?.data.antwoord).toBe("Groen, zoals geadviseerd.");
    // volgende is het merge-akkoord: Enter doet niets
    await expect(page.locator("#focus-lijf")).toContainText("Merge #1 op GitHub");
    await expect(page.locator("#focus-lijf")).not.toContainText("Enter = geadviseerd antwoord");
    await page.locator("#focus-lijf").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect((await writes(page)).some((w) => w.pad === "wacht/akkoord-merge")).toBe(false);
    await page.keyboard.press("l");
    await expect(page.locator("#focus-teller")).toContainText("2 van 4");
  });

  test("ontwerp v5: aanbevolen en gevolg op de kaart, uitstellen in één tik, weekoverzicht", async ({ page }, info) => {
    await openBord(page);
    const kaart = page.locator('#aandacht [data-id="w:besluit-kleur"]');
    await expect(kaart.locator(".aanbevolen")).toContainText("Groen past bij de huisstijl.");
    // één tik: volgende week
    await page.locator('#aandacht [data-id="w:actie-instelling"]').getByRole("button", { name: "Volgende week" }).click();
    await expect.poll(async () => (await writes(page)).find((w) => w.pad === "wacht/actie-instelling")?.data.geparkeerd_tot ?? null).not.toBeNull();
    const tot = new Date((await writes(page)).find((w) => w.pad === "wacht/actie-instelling").data.geparkeerd_tot);
    expect(tot.getDay()).toBe(1); // maandag
    expect(tot.getTime()).toBeGreaterThan(Date.now());
    await expect(page.locator("#start-tel")).toHaveText("4");
    // weekoverzicht via het snelmenu, met echte tellingen en eerlijk "niet beschikbaar"
    await page.keyboard.press("Control+k");
    await page.locator("#zoekveld").fill("weekoverzicht");
    await page.locator("#zoekres button", { hasText: "Weekoverzicht" }).click();
    await expect(page.locator("#week")).toBeVisible();
    await expect(page.locator("#week-lijf")).toContainText("besluiten genomen");
    await expect(page.locator("#week-lijf")).toContainText("Niet beschikbaar");
    await expect(page.locator("#week-lijf")).toContainText("1");
  });

  test("Codex #83: Enter op een uitklapper verstuurt geen besluit", async ({ page }, info) => {
    test.skip(info.project.name === "iphone", "sneltoetsen zijn voor het toetsenbord");
    await openBord(page);
    await page.locator("#startknop").click();
    const summary = page.locator("#focus-lijf summary").first();
    await summary.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect((await writes(page)).some((w) => w.pad === "wacht/besluit-kleur")).toBe(false);
  });

  test("Codex #83: geen herhaalde schrijfactie als de controlelezing mislukt", async ({ page }) => {
    await openBord(page);
    // eerste update komt 'unavailable' terug, en elke lezing daarna faalt: de pagina mag niet blind opnieuw schrijven
    await page.evaluate(() => {
      const echteUse = window.claude.use;
      window.claude.use = async (n) => {
        const ns = await echteUse(n);
        if (n !== "db") return ns;
        let eersteUpdate = true;
        const wrap = (ref) => ({ ...ref,
          get: async () => { throw Object.assign(new Error("x"), { code: "unavailable" }); },
          update: async (d) => { await ref.update(d); if (eersteUpdate) { eersteUpdate = false; throw Object.assign(new Error("x"), { code: "unavailable" }); } } });
        return { ...ns, collection: (c) => ({ ...ns.collection(c), doc: (id) => wrap(ns.collection(c).doc(id)) }) };
      };
    });
    await page.evaluate(async () => { DB = await window.claude.use("db"); });
    await page.locator('#aandacht [data-id="w:besluit-kleur"] .keuze').first().click();
    await page.waitForTimeout(2500);
    expect((await writes(page)).filter((w) => w.pad === "wacht/besluit-kleur" && w.data.antwoord).length).toBe(0);
  });

  test("ontwerp v5: S stelt uit tot morgenochtend in Start mijn acties", async ({ page }, info) => {
    test.skip(info.project.name === "iphone", "sneltoetsen zijn voor het toetsenbord");
    await openBord(page);
    await page.locator("#startknop").click();
    await page.locator("#focus-lijf").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("s");
    await expect.poll(async () => (await writes(page)).find((w) => w.pad === "wacht/besluit-kleur")?.data.geparkeerd_tot ?? null).not.toBeNull();
    await expect(page.locator("#focus-teller")).toContainText("van 4");
  });

  test("thema wisselen naar licht en terug", async ({ page }) => {
    await openBord(page);
    await expect(page.locator("html")).not.toHaveAttribute("data-theme", "light");
    await page.locator("#themaknop").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("geweigerde database: duidelijke melding in plaats van eeuwig laden", async ({ page }) => {
    const fouten = await openBord(page, { opties: { dbFout: true } });
    await expect(page.locator("#opgehaald")).toContainText("Log in op claude.ai");
    await expect(page.locator("#dagtitel")).not.toContainText("geladen");
    expect(fouten).toEqual([]);
  });

  test("lege database: eerlijke lege toestanden, geen fouten", async ({ page }) => {
    const fouten = await openBord(page, { fixture: { meta: {} } });
    await expect(page.locator("#dagtitel")).toHaveText("Je hoeft nu niets te doen");
    await expect(page.locator("#aandacht")).toContainText("Je hoeft nu niets te doen");
    await expect(page.locator("#kosten")).toContainText("Geen kosten vastgelegd");
    await expect(page.locator("#regie-actief")).toContainText("nog geen ronde");
    await expect(page.locator("#startknop")).toBeDisabled();
    await page.locator("#t-werk").click();
    await expect(page.locator("#sessies")).toContainText("De regie vult dit overzicht");
    expect(fouten).toEqual([]);
  });

  test("zonder claude.ai-verbinding: duidelijke melding", async ({ page }) => {
    await openBord(page, { opties: { geenDb: true } });
    await expect(page.locator("#opgehaald")).toContainText("Log in op claude.ai");
  });

  test("oude links (#ontwikkeling) openen het juiste tabblad", async ({ page }) => {
    await openBord(page, { hash: "#ontwikkeling" });
    await expect(page.locator("#p-werk")).toBeVisible();
  });

  test("geen horizontale scroll en bediening binnen duimbereik", async ({ page }, info) => {
    await openBord(page);
    await expect(page.locator("#dagtitel")).toHaveText(/acties wachten/);
    for (const tab of ["vandaag", "werk", "testen", "planning", "historie"]) {
      await page.locator("#t-" + tab).click();
      const breed = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(breed, "horizontale scroll op " + tab).toBeLessThanOrEqual(0);
    }
    if (info.project.name === "iphone") {
      const nav = await page.locator("nav.tabs").boundingBox();
      const hoogte = page.viewportSize().height;
      expect(nav.y + nav.height).toBeGreaterThan(hoogte - 2); // tabbalk onderaan
      const knoppen = await page.locator("#tablijst .tab").evaluateAll((b) => b.map((x) => x.getBoundingClientRect().height));
      for (const h of knoppen) expect(h).toBeGreaterThanOrEqual(44);
    }
  });
});
