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

test.describe("Lynn en Loïs: grote figuren", () => {
  test("begroeting, dagoverzicht, Start mijn dag, denken en Animaties uit", async ({ page }) => {
    await openBord(page, { opties: { sampleAntwoord: "Lynn: Feit: er wacht één besluit op je.\nLoïs: Er is één onderdeel live." } });
    const held = page.locator("#ll-held");
    await expect(held).toBeVisible();
    await expect(page.locator("#ll-groet")).toHaveText(/^Goede(morgen|middag|avond|nacht), Bas$/);
    await expect(page.locator("#ll-ballon")).toContainText("Zal ik je kort");
    await expect(page.locator("#ll-som button")).toHaveCount(3);
    await expect(page.locator("#ll-som")).toContainText(/\d+ dingen voor jou/);
    // zonder figuur-bijlage: het portret groot en rond; de kleine gezichtjes zijn weg
    await expect(page.locator("#ll-fig-lynn .ll-fig.rond .portret")).toHaveCSS("background-image", /8b349171115b199659ec96a8734e3321/);
    await expect(page.locator("#sec-assistent .ll-gezichten")).toBeHidden();
    // ze praten niet ongevraagd: nog geen vraag aan Claude
    expect(await page.evaluate(() => window.__samples.length)).toBe(0);
    await page.evaluate(() => llGezicht("lynn", "denk"));
    await expect(page.locator("#ll-fig-lynn .ll-fig")).toHaveAttribute("data-state", "think");
    await page.evaluate(() => llGezicht("lynn", ""));
    await page.locator("#ll-start").click();
    await expect(page.locator("#chatlog .bel.lynn")).toContainText("er wacht één besluit op je.");
    const s = await page.evaluate(() => window.__samples[0]);
    expect(s[s.length - 1].content).toContain("Geef me mijn dagstart");
    await page.locator("#ll-anim").click();
    await expect(page.locator("#sec-assistent")).toHaveClass(/ll-stil/);
    await expect(page.locator("#ll-anim")).toHaveText("Animaties aan");
    expect(await page.evaluate(() => localStorage.getItem("ll.anim"))).toBe("uit");
  });

  test("met figuur-bijlage: de beweegbare figuur met ooglidden", async ({ page }) => {
    await openBord(page);
    await page.evaluate(() => { LL_FIGUUR.lynn = "/_blob/figuur-lynn-test"; tekenHeld(); });
    await expect(page.locator("#ll-fig-lynn .ll-fig.rig img.basis")).toHaveAttribute("src", "/_blob/figuur-lynn-test");
    await expect(page.locator("#ll-fig-lynn .ooglid")).toHaveCount(2);
  });

  test("de hele vraag van de regie staat bij Lynn, het bericht is uitklapbaar", async ({ page }) => {
    const f = maakFixture();
    const lang = "Het onderzoek naar het API-tegoed is doorgezet. Een API-sleutel aanmaken en koppelen valt onder geheimen en kosten: dat doe je zelf. Geef dat akkoord in de regiechat als je het wilt.";
    f.inbox.q3 = { tekst: "Mijn lange oorspronkelijke bericht over het tegoed", vraag: lang, status: "vraag", sleutel: "kx-q3", verstuurd_op: nu(-1), vraag_op: nu(-1), bijgewerkt: nu(-1), bijlagen: [] };
    await openBord(page, { fixture: f });
    const k = page.locator('#ll-tedoen [data-ll="i:q3"]');
    await expect(k.locator(".vraagvol")).toHaveText(lang);
    await k.locator("summary").click();
    await expect(k.locator("details .kort")).toHaveText("Mijn lange oorspronkelijke bericht over het tegoed");
  });

  test("niet-eigenaar ziet geen figuren", async ({ page }) => {
    await openBord(page, { opties: { eigenaar: false } });
    await expect(page.locator("#ll-held")).toBeHidden();
  });
});

test.describe("Loïs: gezien", () => {
  test("Gezien haalt een oplevering uit de lijst, Eerder gezien zet hem terug; een volgende fase is weer nieuw", async ({ page }) => {
    await openBord(page);
    const ol = page.locator("#ll-opgeleverd");
    const kaart = ol.locator('[data-ll="o:app-2"]');
    await expect(kaart).toContainText("Agenda (test)");
    await kaart.getByRole("button", { name: "Gezien ✓" }).click();
    await expect(ol.locator('[data-ll="o:app-2"]')).toHaveCount(0);
    const g = (await writes(page)).filter((x) => x.pad === "assistent/geheugen").pop();
    expect(Object.keys(g.data.gezien_op)).toEqual(["app-2@review"]);
    await ol.getByText("Eerder gezien (1)").click();
    await ol.locator('[data-ll="g:app-2"]').getByRole("button", { name: "Terugzetten" }).click();
    await expect(ol.locator('[data-ll="o:app-2"]')).toBeVisible();
    // opnieuw gezien, daarna gaat het onderdeel naar de volgende fase: dan staat het er weer
    await ol.locator('[data-ll="o:app-2"]').getByRole("button", { name: "Gezien ✓" }).click();
    await expect(ol.locator('[data-ll="o:app-2"]')).toHaveCount(0);
    await page.evaluate(() => window.__zetDoc("pakketten/app-2", { fase: "uitrol", bijgewerkt: new Date().toISOString() }));
    await expect(ol.locator('[data-ll="o:app-2"]')).toBeVisible();
  });
});

test.describe("Lynn en Loïs: gesprek per dag en vervolgregel", () => {
  test("een Vervolg-regel halverwege (na een hulpmiddel) wordt knoppen, niet tekst", async ({ page }) => {
    await openBord(page, { opties: { sampleAntwoord: "Lynn: Advies: geef het mee. Zal ik dat doen?\nVervolg: Zet het klaar | Wat is er opgeleverd?\nLynn: Het concept staat klaar." } });
    await page.locator("#assist-vraag").fill("Kan ik opleveringen wegklikken?");
    await page.locator("#assist-stuur").click();
    await expect(page.locator("#chatlog .bel.lynn").last()).toContainText("Het concept staat klaar.");
    await expect(page.locator("#chatlog")).not.toContainText("Vervolg:");
    await expect(page.locator("#ll-vervolg button")).toHaveText(["Zet het klaar", "Wat is er opgeleverd?"]);
  });

  test("een bewaard gesprek van vandaag komt terug, met oude Vervolg-regels eruit gefilterd", async ({ page }) => {
    const f = maakFixture();
    f.assistent = { ...(f.assistent || {}), gesprek: { beurten: [{ role: "user", content: "Hoi" }, { role: "assistant", content: "Lynn: Hallo Bas.\nVervolg: a1 | b2b" }], bijgewerkt: nu(0) } };
    await openBord(page, { fixture: f });
    await expect(page.locator("#chatlog .bel.lynn")).toHaveText(/Hallo Bas\./);
    await expect(page.locator("#chatlog")).not.toContainText("Vervolg:");
  });

  test("een gesprek van gisteren komt niet terug; een open gesprek begint na middernacht leeg", async ({ page }) => {
    const f = maakFixture();
    f.assistent = { ...(f.assistent || {}), gesprek: { beurten: [{ role: "user", content: "Oude vraag" }, { role: "assistant", content: "Lynn: Oud antwoord." }], dag: "2000-01-01", bijgewerkt: "2000-01-01T10:00:00Z" } };
    await openBord(page, { fixture: f, opties: { sampleAntwoord: "Lynn: Nieuw antwoord." } });
    await expect(page.locator("#chatlog")).not.toContainText("Oud antwoord.");
    await page.locator("#assist-vraag").fill("Eerste vraag");
    await page.locator("#assist-stuur").click();
    await expect(page.locator("#chatlog .bel.lynn")).toHaveText(/Nieuw antwoord\./);
    const g = (await writes(page)).filter((x) => x.pad === "assistent/gesprek").pop();
    expect(g.data.dag).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // de pagina blijft open tot na middernacht
    await page.evaluate(() => { LL.gesprekDag = "2000-01-01"; tekenHeld(); });
    await expect(page.locator("#chatlog .bel")).toHaveCount(0);
    expect(await page.evaluate(() => GESPREK.length)).toBe(0);
  });
});

test("Loïs krijgt de al geziene opleveringen mee", async ({ page }) => {
  await openBord(page, { opties: { sampleAntwoord: "Loïs: Je hebt alles al gezien." } });
  await page.locator('#ll-opgeleverd [data-ll="o:app-2"]').getByRole("button", { name: "Gezien ✓" }).click();
  await page.locator("#assist-vraag").fill("Wat is er opgeleverd?");
  await page.locator("#assist-stuur").click();
  await expect(page.locator("#chatlog .bel.lois")).toBeVisible();
  const s = await page.evaluate(() => window.__samples[0]);
  expect(s[0].content).toContain('"opgeleverd_al_gezien":["Agenda (test)"]');
  expect(s[0].content).toContain("zeg niet dat er niets is opgeleverd");
});

test("vraagbalk direct onder de panelen; alleen de laatste beurt open, eerdere ingeklapt", async ({ page }, info) => {
  const f = maakFixture();
  f.assistent = { ...(f.assistent || {}), gesprek: { beurten: [{ role: "user", content: "Eerste vraag" }, { role: "assistant", content: "Lynn: Eerste antwoord." }], bijgewerkt: nu(0) } };
  await openBord(page, { fixture: f, opties: { sampleAntwoord: "Loïs: Tweede antwoord." } });
  const y = async (sel) => (await page.locator(sel).boundingBox()).y;
  expect(await y("#assist-form")).toBeGreaterThan(await y("#ll-panelen"));
  expect(await y("#chatlog")).toBeGreaterThan(await y("#assist-form"));
  await expect(page.locator("#chatlog .bel.lynn")).toBeVisible(); // één beurt: niets ingeklapt
  await page.locator("#assist-vraag").fill("Tweede vraag");
  await page.locator("#assist-stuur").click();
  await expect(page.locator("#chatlog .bel.lois")).toHaveText(/Tweede antwoord\./);
  const eerder = page.locator("#chatlog details.ll-eerder");
  await expect(eerder.locator("summary")).toHaveText("Eerder in dit gesprek (1)");
  await expect(page.locator("#chatlog .bel.lynn")).toBeHidden();
  await eerder.locator("summary").click();
  await expect(page.locator("#chatlog .bel.lynn")).toHaveText(/Eerste antwoord\./);
  await page.locator("#sec-assistent").screenshot({ path: "C:/Users/Bas/AppData/Local/Temp/claude/s/931791094761/scratchpad/shots/vraagbalk-" + info.project.name + ".png" });
});

test.describe("Lynn: snel taken oppakken", () => {
  test("Lynn · Te doen toont ook je andere acties, met Openen en Later met een moment", async ({ page }) => {
    await openBord(page);
    const td = page.locator("#ll-tedoen");
    await expect(td.locator('[data-ll="w:besluit-kleur"]')).toBeVisible();
    const merge = td.locator('[data-ll="a:akkoord-merge"]');
    await expect(merge).toContainText("Merge van #1");
    await expect(merge).toContainText("± 3 min");
    await expect(page.locator("#ll-som")).toContainText("dingen voor jou");
    await merge.getByText("Later…").click();
    await merge.getByRole("button", { name: "Morgenochtend" }).click();
    await expect.poll(async () => (await page.evaluate(() => window.__writes)).some((w) => w.pad === "wacht/akkoord-merge" && w.data.geparkeerd_tot)).toBe(true);
    await td.locator('[data-ll="w:besluit-kleur"]').waitFor();
    await page.locator('#ll-tedoen [data-ll^="a:"]').first().getByRole("button", { name: "Openen" }).click();
    await expect(page.locator("#focus")).toBeVisible();
    await expect(page.locator("#focus-teller")).toHaveText("1 van 1");
  });

  test("Heb je 5 minuten: de kortste acties, samen hoogstens 5 minuten", async ({ page }) => {
    await openBord(page);
    const k = page.locator("#ll-tedoen .ll-snel");
    await expect(k).toContainText("Heb je 5 minuten?");
    const n = await page.evaluate(() => llSnelLijst().reduce((m, w) => m + minutenVoor(w), 0));
    expect(n).toBeLessThanOrEqual(5);
    await k.click();
    await expect(page.locator("#focus")).toBeVisible();
  });

  test("na Start mijn dag: Begin met de eerste opent je acties", async ({ page }) => {
    await openBord(page, { opties: { sampleAntwoord: "Lynn: Er wacht een besluit.\nLoïs: Eén ding is live." } });
    await page.locator("#ll-start").click();
    const b = page.locator("#chatlog .ll-begin");
    await expect(b).toContainText("Begin met de eerste");
    await b.click();
    await expect(page.locator("#focus")).toBeVisible();
  });

  test("sneltoetsen: V naar de vraagbalk, J naar de eerste kaart bij Lynn, A start je acties", async ({ page, isMobile }) => {
    test.skip(!!isMobile, "alleen met toetsenbord");
    await openBord(page);
    await page.locator("body").click({ position: { x: 2, y: 2 } });
    await page.keyboard.press("v");
    await expect(page.locator("#assist-vraag")).toBeFocused();
    await page.locator("#assist-vraag").blur();
    await page.keyboard.press("j");
    await expect(page.locator("#ll-tedoen-lijst > li[data-ll]").first()).toBeFocused();
    await page.keyboard.press("a");
    await expect(page.locator("#focus")).toBeVisible();
  });

  test("meidenstemmen: Lynn en Loïs elk een eigen lichte stem", async ({ page }) => {
    await openBord(page);
    const st = await page.evaluate(() => LL_STEM);
    expect(st.lynn.voice).not.toBe(st.lois.voice);
    expect(st.lynn.rate).toBeGreaterThan(1);
  });
});

test.describe("Loïs: feestje en weekoverzicht", () => {
  test("iets nieuw live sinds je vorige bezoek: Live!-kaartje", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ll.live", "[]"));
    await openBord(page);
    await expect(page.locator("#ll-feest")).toContainText("Live!");
    await expect(page.locator("#ll-feest")).toContainText("Regiebord 1");
  });

  test("eerste bezoek: geen feestje, wel onthouden", async ({ page }) => {
    await openBord(page);
    await expect(page.locator("#ll-feest")).toBeHidden();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ll.live")).length)).toBeGreaterThan(0);
  });

  test("op vrijdag: Deze week opgeleverd", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-18T10:00:00+01:00"));
    const f = maakFixture();
    for (const p of Object.values(f.pakketten)) if (p && typeof p === "object") p.bijgewerkt = "2026-12-16T10:00:00+01:00";
    await openBord(page, { fixture: f });
    await expect(page.locator('#ll-opgeleverd [data-ll="week"]')).toContainText("Deze week opgeleverd");
  });
});

test("inbox: afgehandeld en twee dagen stil gaat naar Eerder", async ({ page }) => {
  const f = maakFixture();
  f.inbox.oudstil = { tekst: "Oud verzoek dat al is afgehandeld", status: "doorgezet", terugkoppeling: "Gedaan.", sleutel: "kx-oud", verstuurd_op: nu(-100), bijgewerkt: nu(-80), bijlagen: [] };
  await openBord(page, { fixture: f });
  await expect(page.locator("#inbox-lijst")).not.toContainText("Oud verzoek dat al is afgehandeld");
  await expect(page.locator("#inbox-ouder")).toContainText("Oud verzoek dat al is afgehandeld");
});

test("Loïs: een oplevering van de regie staat bovenaan, de onderdelen blijven eronder zichtbaar", async ({ page }) => {
  const f = maakFixture();
  f.meta.opgeleverd = { lijst: [{ id: "ag-1", titel: "Agenda-ontwerpen (test)", fase: "review", samenvatting: "Drie ontwerpen." }] };
  await openBord(page, { fixture: f });
  const kaarten = page.locator("#ll-opgeleverd-lijst > [data-ll^='o:']");
  await expect(kaarten.first()).toHaveAttribute("data-ll", "o:ag-1");
  await expect(kaarten).toHaveCount(3);
  expect(await page.evaluate(() => llAlleOpleveringen().length)).toBeGreaterThan(1);
});
