/* v6: Lynn en Loïs als primaire bediening van het bord. Fictieve testset; de nagebootste Claude staat in mock-claude.js.
   Gecontroleerd: plaats bovenaan het Overzicht, antwoorden per persoon, opdrachten alleen na Verstuur in de inbox,
   terugkoppeling op die opdrachten, gedeeld geheugen (collectie assistent), alleen voor de eigenaar, en inspreken op
   de iPhone via de spraakherkenning van de browser. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

const writes = (page) => page.evaluate(() => window.__writes);
const vraag = async (page, q) => { const v = page.locator("#assist-vraag"); await v.fill(q); await v.press("Enter"); };

test.describe("Lynn en Loïs", () => {
  test("staan bovenaan het Overzicht en antwoorden ieder met hun eigen naam", async ({ page }) => {
    const fouten = await openBord(page, { opties: { sampleAntwoord: "Lynn: Er wacht één besluit op je.\nLoïs: Inloggen (test) is live." } });
    const sec = page.locator("#p-vandaag > #sec-assistent");
    await expect(sec).toBeVisible();
    const boven = await page.evaluate(() => { const a = document.getElementById("sec-assistent").getBoundingClientRect().top; const b = document.getElementById("sec-aandacht").getBoundingClientRect().top; return a < b; });
    expect(boven).toBe(true);
    await expect(page.locator("#ll-lynn")).toHaveCSS("background-image", /8b349171115b199659ec96a8734e3321/);
    await vraag(page, "Hoe staan we ervoor?");
    await expect(page.locator("#chatlog .bel.lynn")).toContainText("Er wacht één besluit op je.");
    await expect(page.locator("#chatlog .bel.lois")).toContainText("Inloggen (test) is live.");
    const o = await page.evaluate(() => window.__sampleOpties[0]);
    expect(o.cache).toBe(false);
    expect(o.tools).toEqual(["stel_opdracht_voor", "onthoud", "open_tab", "toon_beeld", "begeleid_acties"]);
    const w = await writes(page);
    expect(w.map((x) => x.pad)).toContain("assistent/gesprek");
    expect(w.every((x) => x.pad.startsWith("assistent/"))).toBe(true);
    expect(fouten).toEqual([]);
  });

  test("gesprek: feit, aanname en advies als label en de vervolgregel als knoppen", async ({ page }) => {
    const antwoord = "Lynn: Feit: er wacht één besluit op je. Advies: neem dat eerst.\nLoïs: Aanname: het formulier is nog niet getest.\nVervolg: Waarom eerst het besluit? | Wat kan wachten?";
    await openBord(page, { opties: { sampleAntwoord: antwoord } });
    await vraag(page, "Wat doe ik eerst?");
    const lynn = page.locator("#chatlog .bel.lynn");
    await expect(lynn.locator(".lbl-feit")).toHaveText("Feit");
    await expect(lynn.locator(".lbl-advies")).toHaveText("Advies");
    await expect(page.locator("#chatlog .bel.lois .lbl-aanname")).toHaveText("Aanname");
    await expect(page.locator("#chatlog")).not.toContainText("Vervolg");
    const v = page.locator("#ll-vervolg button");
    await expect(v).toHaveText(["Waarom eerst het besluit?", "Wat kan wachten?"]);
    const s0 = await page.evaluate(() => window.__samples[0][0].content);
    expect(s0).toContain("Feit:");
    expect(s0).toContain("Vervolg:");
    expect(s0).toContain("Noem geen ids");
    // de vervolgknop stelt de vraag; het opgeslagen gesprek bevat geen vervolgregel
    await v.first().click();
    await expect(page.locator("#chatlog .bel.jij").last()).toHaveText("Waarom eerst het besluit?");
    const g = (await writes(page)).filter((x) => x.pad === "assistent/gesprek").pop();
    expect(g.data.beurten.some((b) => /Vervolg:/.test(b.content))).toBe(false);
  });

  test("zonder hulpmiddelen valt de vraag terug op een gewoon gesprek", async ({ page }) => {
    await openBord(page, { opties: { sampleZonderHulpmiddelen: true } });
    await vraag(page, "Wat is er opgeleverd?");
    await expect(page.locator("#chatlog .bel.lynn").last()).toContainText("Testantwoord");
    const o = await page.evaluate(() => window.__sampleOpties);
    expect(o).toHaveLength(1); // de geweigerde aanroep met tools telt de mock niet
  });

  test("een opdracht is eerst een concept en gaat pas na Verstuur naar de inbox; daarna volgt de terugkoppeling", async ({ page }) => {
    await openBord(page, { opties: { sampleHulpmiddel: { name: "stel_opdracht_voor", input: { aan: "Bouwsessie B", opdracht: "Zoek uit waarom Formulier (test) vastzit.", actie_id: "app-1" } },
      sampleAntwoord: "Lynn: Ik heb een concept-opdracht klaargezet; jij beslist of die verstuurd wordt." } });
    await vraag(page, "Laat de bouwsessie uitzoeken waarom het formulier vastzit");
    const c = page.locator(".ll-concept");
    await expect(c).toContainText("nog niet verstuurd");
    await expect(c).toContainText("Bouwsessie B");
    expect((await writes(page)).some((x) => x.pad.startsWith("inbox/"))).toBe(false);
    await c.locator("textarea").fill("Zoek uit waarom Formulier (test) vastzit en meld het op het bord.");
    await c.getByRole("button", { name: "Verstuur naar de regie" }).click();
    await expect(c).toContainText("Opdracht verstuurd naar de regie");
    const w = (await writes(page)).find((x) => x.pad.startsWith("inbox/"));
    expect(w.data).toMatchObject({ soort: "opdracht", bron: "lynn-lois", aan: "Bouwsessie B", actie_id: "app-1", status: "nieuw" });
    expect(w.data.tekst).toBe("Opdracht via Lynn voor Bouwsessie B: Zoek uit waarom Formulier (test) vastzit en meld het op het bord.");
    // het geheugen wordt na het versturen apart geschreven: wacht tot die schrijfactie er is
    await expect.poll(async () => (await writes(page)).filter((x) => x.pad === "assistent/geheugen").pop()?.data?.opdrachten?.[0]?.inbox_id).toBe(w.pad.split("/")[1]);
    // de regie verwerkt de opdracht: de status verschijnt vanzelf bij het concept
    await page.evaluate((pad) => window.__zetDoc(pad, { status: "klaar", terugkoppeling: "Sleutel ontbrak; aangevraagd." }), w.pad);
    await expect(c.locator(".ll-status")).toHaveText("Status bij de regie: afgerond · Sleutel ontbrak; aangevraagd.");
  });

  test("Niet versturen laat het concept verdwijnen zonder iets te schrijven", async ({ page }) => {
    await openBord(page, { opties: { sampleHulpmiddel: { name: "stel_opdracht_voor", input: { aan: "Regie", opdracht: "Iets." } } } });
    await vraag(page, "Zet iets door");
    await page.locator(".ll-concept").getByRole("button", { name: "Niet versturen" }).click();
    await expect(page.locator(".ll-concept")).toHaveCount(0);
    expect((await writes(page)).some((x) => x.pad.startsWith("inbox/"))).toBe(false);
  });

  test("gedeeld geheugen: het gesprek van een ander apparaat staat er, en onthoud schrijft naar assistent/geheugen", async ({ page }) => {
    const f = maakFixture();
    f.assistent = { gesprek: { beurten: [{ role: "user", content: "Vorige vraag op de iPhone" }, { role: "assistant", content: "Loïs: Antwoord van gisteren." }] } };
    await openBord(page, { fixture: f, opties: { sampleHulpmiddel: { name: "onthoud", input: { feit: "Bas neemt besluiten het liefst 's ochtends." } } } });
    await expect(page.locator("#chatlog .bel.jij")).toHaveText("Vorige vraag op de iPhone");
    await expect(page.locator("#chatlog .bel.lois")).toContainText("Antwoord van gisteren.");
    await vraag(page, "Onthoud dat ik besluiten het liefst 's ochtends neem");
    await expect(page.locator("#chatlog .bel")).toHaveCount(4);
    const g = (await writes(page)).filter((x) => x.pad === "assistent/geheugen").pop();
    expect(g.data.feiten[0].t).toBe("Bas neemt besluiten het liefst 's ochtends.");
    const s = await page.evaluate(() => window.__samples[0]);
    expect(s.map((b) => b.role)).toEqual(["user", "assistant", "user"]);
    expect(s[0].content).toContain("Vorige vraag op de iPhone");
  });

  test("terugkoppeling: Loïs meldt wat er sinds de vorige keer veranderde", async ({ page }) => {
    const f = maakFixture();
    f.inbox.i9 = { tekst: "Opdracht via Lynn voor Regie: Kijk de agenda na.", soort: "opdracht", bron: "lynn-lois", status: "klaar", terugkoppeling: "Nagekeken, alles goed.", sleutel: "kx-9", verstuurd_op: new Date().toISOString(), bijlagen: [] };
    f.assistent = { geheugen: { gezien: { inbox: { i9: "nieuw" }, pakketten: { "app-1": "gepland" } } } };
    await openBord(page, { fixture: f });
    const t = page.locator("#ll-terug");
    await expect(t).toContainText("Kijk de agenda na.");
    await expect(t).toContainText("afgerond · Nagekeken, alles goed.");
    await expect(t).toContainText("Formulier (test) staat nu op");
    await t.getByRole("button", { name: "Gezien" }).click();
    await expect(t).toBeHidden();
    const g = (await writes(page)).filter((x) => x.pad === "assistent/geheugen").pop();
    expect(g.data.gezien.inbox.i9).toBe("klaar");
  });

  test("voor een niet-eigenaar: geen illustraties, geen gesprek, geen terugkoppeling", async ({ page }) => {
    const f = maakFixture();
    f.assistent = { geheugen: { gezien: { inbox: {}, pakketten: { "app-1": "gepland" } } } };
    await openBord(page, { fixture: f, opties: { eigenaar: false } });
    await expect(page.locator("#assist-uitleg")).toContainText("als eigenaar");
    await expect(page.locator("#ll-lynn")).toHaveText("Ly");
    await expect(page.locator("#ll-lynn")).toHaveCSS("background-image", "none");
    await expect(page.locator("#assist-form")).toBeHidden();
    await expect(page.locator("#ll-terug")).toBeHidden();
  });

  test("inspreken zonder dictation: de spraakherkenning van de browser vult en verstuurt de vraag", async ({ page }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = window.webkitSpeechRecognition = class {
        start() { setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "Hoe ver zijn we" }], { isFinal: true })] }); this.onend?.(); }, 20); }
        stop() { this.onend?.(); }
      };
    });
    await openBord(page);
    const mic = page.locator("#ll-mic");
    await expect(mic).toBeVisible();
    await mic.click();
    await expect(page.locator("#chatlog .bel.jij")).toHaveText("Hoe ver zijn we");
    const s = await page.evaluate(() => window.__samples);
    expect(s[0][0].content.endsWith("Bas: Hoe ver zijn we")).toBe(true);
  });

  test("inspreken geweigerd: een rustige verwijzing naar de microfoon van het toetsenbord", async ({ page }) => {
    await page.addInitScript(() => {
      window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onerror?.({ error: "not-allowed" }); this.onend?.(); }, 20); } stop() {} };
    });
    await openBord(page);
    await page.locator("#ll-mic").click();
    await expect(page.locator("#assist-uitleg")).toContainText("microfoon van je toetsenbord");
    expect(await page.evaluate(() => window.__samples.length)).toBe(0);
  });
});
