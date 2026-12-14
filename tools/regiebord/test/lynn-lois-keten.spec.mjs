/* Eerste liveversie Lynn en Loïs: de hele keten vanaf het bord. Een agent stelt een vraag (besluitkaart of
   inboxvraag), die staat vanzelf bij Lynn; Bas antwoordt daar; het antwoord staat in de database op de plek waar de
   regie het ophaalt en doorzet; na verwerking komt de vraag niet terug en verdwijnt de afgeronde actie.
   Loïs toont echte opleveringen, met de technische details ingeklapt. Fictieve testset. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

const writes = (page) => page.evaluate(() => window.__writes);
const nu = (uur = 0) => new Date(Date.now() + uur * 36e5).toISOString();

test.describe("Lynn en Loïs: keten vanaf het bord", () => {
  test("besluit van een agent: bij Lynn, beantwoord, verwerkt, en daarna weg", async ({ page }) => {
    await openBord(page);
    const td = page.locator("#ll-tedoen");
    const kaart = td.locator('[data-ll="w:besluit-kleur"]');
    await expect(kaart).toContainText("Kleurkeuze voor de knop");
    await expect(kaart).toContainText("Bouwsessie A");
    await expect(kaart).toContainText("± 1 min");
    await expect(kaart).toContainText("Aanbeveling van de regie: Groen past bij de huisstijl.");
    // het akkoord met keuzes is altijd mens: nooit bij Lynn te beantwoorden
    await expect(td.locator('[data-ll="w:akkoord-keuzes"]')).toHaveCount(0);
    await kaart.getByRole("button", { name: "Groen" }).click();
    await expect(td.locator('[data-ll="w:besluit-kleur"]')).toHaveCount(0);
    const w = (await writes(page)).find((x) => x.pad === "wacht/besluit-kleur");
    expect(w.data).toMatchObject({ antwoord: "Groen, zoals geadviseerd.", antwoord_verwerkt: false });
    // de regie zet het antwoord door en sluit de kaart af: hij komt niet terug, ook niet na verversen
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { antwoord_verwerkt: true }));
    await expect(td.locator('[data-ll="w:besluit-kleur"]')).toHaveCount(0);
    await expect(page.locator('#sec-aandacht [data-id="w:besluit-kleur"]')).toHaveCount(0); // staat onder 'Wacht op anderen'
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { status: "afgehandeld" }));
    await expect(page.locator('main [data-id="w:besluit-kleur"]')).toHaveCount(0);
    // het antwoord staat in de database, dus ook een nieuw geladen bord toont de vraag niet meer
    expect(await page.evaluate(() => llVragen().some((v) => v.w && v.w._id === "besluit-kleur"))).toBe(false);
  });

  test("inboxvraag van de regie: antwoord via Lynn komt als gekoppeld antwoord in de inbox, één keer", async ({ page }) => {
    const f = maakFixture();
    f.inbox.q1 = { tekst: "Plan de gezinstest in", vraag: "Welke dag past voor de gezinstest?", status: "vraag", aan: "Bouwsessie B", sleutel: "kx-q1", verstuurd_op: nu(-2), vraag_op: nu(-2), bijgewerkt: nu(-2), bijlagen: [] };
    await openBord(page, { fixture: f });
    const kaart = page.locator('#ll-tedoen [data-ll="i:q1"]');
    await expect(kaart).toContainText("Welke dag past voor de gezinstest?");
    await expect(kaart).toContainText("namens Bouwsessie B");
    await expect(kaart).toContainText("Over je bericht: “Plan de gezinstest in”");
    // een concept met soort in het gewone inboxformulier blijft staan en gaat niet mee (Codex #114)
    await page.locator("#inbox-tekst").fill("Mijn eigen concept voor de regie");
    await kaart.locator("textarea").fill("Zaterdagochtend");
    await kaart.getByRole("button", { name: "Antwoord" }).click();
    await expect(page.locator('#ll-tedoen [data-ll="i:q1"]')).toHaveCount(0);
    const w = await writes(page);
    const antw = w.filter((x) => x.pad.startsWith("inbox/") && x.data.antwoord_op_bericht === "q1");
    expect(antw).toHaveLength(1);
    expect(antw[0].data).toMatchObject({ soort: "antwoord" });
    await expect(page.locator("#inbox-tekst")).toHaveValue("Mijn eigen concept voor de regie");
    expect(w.filter((x) => x.pad.startsWith("inbox/") && x.data.tekst === "Mijn eigen concept voor de regie")).toHaveLength(0);
    expect(antw[0].data.tekst).toMatch(/Zaterdagochtend$/);
    expect(w.find((x) => x.pad === "inbox/q1").data).toMatchObject({ laatste_antwoord: "Zaterdagochtend" });
    // een vervolgvraag op hetzelfde bericht (vraag_op later) staat weer bij Lynn; de oude komt niet terug
    await page.evaluate((t) => window.__zetDoc("inbox/q1", { vraag_op: t, vraag: "En welke tijd?" }), nu(1));
    await expect(page.locator('#ll-tedoen [data-ll="i:q1"]')).toContainText("En welke tijd?");
  });

  test("eigen antwoord op een besluit bij Lynn: veld leeg na verzenden, het bord ververst weer (Codex #114)", async ({ page }) => {
    await openBord(page);
    const kaart = page.locator('#ll-tedoen [data-ll="w:besluit-kleur"]');
    await kaart.getByText("Ander antwoord typen").click();
    await kaart.locator("textarea.antwoordtekst").fill("Paars graag");
    await kaart.getByRole("button", { name: "Verstuur" }).click();
    await expect(page.locator('#ll-tedoen [data-ll="w:besluit-kleur"]')).toHaveCount(0);
    expect(await page.evaluate(() => typtIets())).toBe(false);
    expect((await writes(page)).find((x) => x.pad === "wacht/besluit-kleur").data.antwoord).toBe("Paars graag");
    // een latere update van de database komt gewoon op het bord
    await page.evaluate(() => window.__zetDoc("wacht/kosten-open", { titel_kort: "Opslag nu bijgewerkt" }));
    await expect(page.locator("#sec-aandacht")).toContainText("Opslag nu bijgewerkt");
  });

  test("onverzonden antwoord bij Lynn blijft staan bij een verversing, ook zonder focus (Codex #114)", async ({ page }) => {
    const f = maakFixture();
    f.inbox.q2 = { tekst: "Bericht", vraag: "Welke kleur?", status: "vraag", sleutel: "kx-q2", verstuurd_op: nu(-1), vraag_op: nu(-1), bijgewerkt: nu(-1), bijlagen: [] };
    await openBord(page, { fixture: f });
    const ta = page.locator('#ll-tedoen [data-ll="i:q2"] textarea');
    await ta.fill("Half getypt");
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    await page.evaluate(() => { window.__zetDoc("wacht/kosten-open", { titel_kort: "Iets anders" }); tekenAlles(); tekenPanelen(); });
    await expect(page.locator('#ll-tedoen [data-ll="i:q2"] textarea')).toHaveValue("Half getypt");
  });

  test("Loïs: echte opleveringen met stand, beeld, demo, voorkeur en ingeklapte details", async ({ page }) => {
    const f = maakFixture();
    f.meta.opgeleverd = { lijst: [{ id: "ag-1", titel: "Agenda-ontwerpen (test)", fase: "review", samenvatting: "Drie ontwerpen naast de huidige agenda.",
      voor: { id: "voor1", naam: "Huidig" }, na: { id: "na1", naam: "Ontwerp A" }, demos: [{ naam: "Ontwerp A", url: "https://example.com/a" }, { naam: "Kapot", url: "javascript:alert(1)" }],
      voorkeur_vragen: true, keuzes: ["Ontwerp A", "Ontwerp B"], pr: 109, details: "Prototypes als losse pagina; nog niet gepubliceerd." }] };
    await openBord(page, { fixture: f });
    const k = page.locator('#ll-opgeleverd [data-ll="o:ag-1"]');
    await expect(k).toContainText("Agenda-ontwerpen (test)");
    await expect(k.locator(".ll-stappen .aan")).toHaveText(["Gebouwd", "Getest"]);
    await expect(k.locator(".vergelijk img")).toHaveCount(2);
    await expect(k.getByRole("link", { name: "Ontwerp A ↗" })).toHaveAttribute("href", "https://example.com/a");
    await expect(k.getByRole("link", { name: /Kapot/ })).toHaveCount(0);
    await expect(k.locator("details.tech")).not.toHaveAttribute("open", "");
    await expect(k.locator("details.tech .kort")).toBeHidden();
    await k.getByRole("button", { name: "Voorkeur: Ontwerp B" }).click();
    await expect.poll(async () => (await writes(page)).filter((x) => x.pad.startsWith("inbox/")).map((x) => x.data.tekst)).toContainEqual(expect.stringContaining("Voorkeur bij \"Agenda-ontwerpen (test)\": Ontwerp B"));
  });

  test("Loïs zonder opleverlijst: recent gebouwde onderdelen, niets verzonnen", async ({ page }) => {
    await openBord(page);
    const ol = page.locator("#ll-opgeleverd");
    await expect(ol).toContainText("Agenda (test)");
    await expect(ol).not.toContainText("Formulier (test)"); // nog in bouw
    await expect(ol).not.toContainText("Oude stap (test)"); // ouder dan twee weken
  });

  test("toon_beeld zet het beeld van een oplevering in het gesprek; gebruik telt mee", async ({ page }) => {
    const f = maakFixture();
    f.meta.opgeleverd = { lijst: [{ id: "ag-1", titel: "Agenda-ontwerpen (test)", fase: "review", na: { id: "na1", naam: "Ontwerp A" }, voor: { id: "voor1" } }] };
    await openBord(page, { fixture: f, opties: { sampleHulpmiddel: { name: "toon_beeld", input: { id: "ag-1" } }, sampleAntwoord: "Loïs: Feit: het ontwerp staat klaar voor review." } });
    const v = page.locator("#assist-vraag"); await v.fill("Laat het agenda-ontwerp zien"); await v.press("Enter");
    await expect(page.locator("#chatlog img.ll-beeld")).toHaveAttribute("src", "/_blob/na1");
    await expect(page.locator("#ll-gebruik")).toContainText("Vandaag 1 van 80 vragen");
    const g = (await writes(page)).filter((x) => x.pad === "assistent/geheugen").pop();
    expect(g.data.gebruik.vragen).toBe(1);
  });

  test("niet-eigenaar ziet geen Te doen of Opgeleverd", async ({ page }) => {
    await openBord(page, { opties: { eigenaar: false } });
    await expect(page.locator("#ll-panelen")).toBeHidden();
  });
});
