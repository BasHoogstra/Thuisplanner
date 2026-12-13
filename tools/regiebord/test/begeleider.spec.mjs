/* P1: actiebegeleider. Praktijkscenario's (pushproef met Pages-variabelen, merge, bundel notitiebesluiten,
   acceptatietests) met een fictieve testset. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { scenarioFixture, NEP_TOKEN } from "./scenario-fixture.mjs";

const writes = (page) => page.evaluate(() => window.__writes);
const kaart = (page, id) => page.locator(`#p-vandaag [data-id="w:${id}"]`).first();
const gids = (page) => page.locator("#gids");

test.describe("actiebegeleider", () => {
  test("niet meer nodige acties staan niet in de lijst; bundel is één kaart", async ({ page }) => {
    const fouten = await openBord(page, { fixture: scenarioFixture() });
    // pushproef, merge, bundel (3 besluiten), tekst met geheim = 6 open acties; de 2 vervallen tellen niet mee
    await expect(page.locator("#dagtitel")).toHaveText("6 acties wachten op jou");
    await expect(page.locator("#p-vandaag")).not.toContainText("Oude actie die vervallen is");
    await expect(page.locator("#p-vandaag")).not.toContainText("Actie met verlopen geldigheid");
    const bundel = page.locator('#p-vandaag [data-id="bundel:Notities NT1–NT9"]');
    await expect(bundel).toHaveCount(1);
    await expect(bundel.locator(".bundelleden li")).toHaveCount(3);
    // de laatste controle van de regie is meer dan een dag oud: dat staat erbij
    await expect(kaart(page, "merge-9")).toContainText("Laatst nagekeken door de regie");
    expect(fouten).toEqual([]);
  });

  test("pushproef: wat, waarom, waar, hoe, links, kopieerbare waarden en nooit de geheime sleutel", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij \(3 stappen\)/ }).click();
    const g = gids(page);
    await expect(g).toBeVisible();
    await expect(g.locator(".wwwh")).toContainText("Zonder deze variabelen bouwt staging");
    await expect(g.locator(".wwwh")).toContainText("Variables and secrets");
    await expect(g.locator(".wwwh")).toContainText("3 stappen");
    await expect(g.locator('.gidslinks a[href="https://dash.cloudflare.com/"]')).toBeVisible();
    await expect(g.locator("#gids-teller")).toHaveText("stap 1 van 3");
    await g.getByRole("button", { name: /Gedaan, volgende stap/ }).click();
    await expect(g.locator("#gids-teller")).toHaveText("stap 2 van 3");
    await expect(g.locator(".waarde code")).toHaveText(["VITE_PUSHPROEF", "1", "VITE_VAPID_PUBLIC_KEY", "BFAKE-publieke-testsleutel-0000"]);
    await expect(g.locator(".geheimnoot")).toContainText("wachtwoordkluis");
    // voortgang staat in de database
    const w = (await writes(page)).find((x) => x.pad === "wacht/pushproef-vars" && x.data.voortgang);
    expect(Object.keys(w.data.voortgang.stappen)).toEqual(["v1"]);
    expect(w.data.gemeld_gereed).toBeUndefined();
    // later verder: sluiten en de kaart toont waar je was
    await g.getByRole("button", { name: "Sluiten" }).click();
    await expect(kaart(page, "pushproef-vars").getByRole("button", { name: "Verder bij stap 2 van 3" })).toBeVisible();
    await expect(kaart(page, "pushproef-vars")).toContainText("1 van 3 stappen klaar");
  });

  test("controle door de regie: na de laatste stap wacht de actie; na goedkeuring verdwijnt hij vanzelf", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await page.evaluate(() => window.__zetDoc("wacht/pushproef-vars", { voortgang: { stappen: { v1: new Date().toISOString(), v2: new Date().toISOString() } } }));
    await kaart(page, "pushproef-vars").getByRole("button", { name: "Verder bij stap 3 van 3" }).click();
    const g = gids(page);
    await expect(g.locator(".controlenoot")).toContainText("de regie kijkt dit na");
    await g.getByRole("button", { name: /Gedaan, laatste stap/ }).click();
    await expect(g.locator(".gidsstap.huidig .stappil")).toHaveText("Regie controleert");
    // niet automatisch gemeld: de regie moet eerst controleren
    expect((await writes(page)).some((x) => x.pad === "wacht/pushproef-vars" && x.data.gemeld_gereed)).toBe(false);
    await page.evaluate(() => window.__zetDoc("wacht/pushproef-vars", { controles: { v3: { uitkomst: "ok", tekst: "Uitrol groen.", op: new Date().toISOString() } } }));
    await expect(g.locator("#gids-titel")).toHaveText("Klaar");
    await g.getByRole("button", { name: "Terug naar het bord" }).click();
    await expect(page.locator("#dagtitel")).toHaveText("5 acties wachten op jou");
    await expect(page.locator("#controle")).toContainText("Alle stappen gecontroleerd");
  });

  test("controle mislukt: de stap gaat terug naar open met de uitleg van de regie", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    const t = new Date(Date.now() - 6e4).toISOString();
    await page.evaluate((t) => window.__zetDoc("wacht/pushproef-vars", { voortgang: { stappen: { v1: t, v2: t, v3: t } }, controles: { v3: { uitkomst: "mislukt", tekst: "De uitrol faalde.", op: new Date().toISOString() } } }), t);
    await kaart(page, "pushproef-vars").getByRole("button", { name: "Verder bij stap 3 van 3" }).click();
    await expect(gids(page).locator(".controle-mis")).toContainText("De uitrol faalde.");
    await expect(gids(page).getByRole("button", { name: "Opnieuw gedaan" })).toBeVisible();
  });

  test("merge: twee stappen zonder controle; na de laatste verdwijnt de actie en staat de PR-link erbij", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "merge-9").getByRole("button", { name: /Begeleid mij \(2 stappen\)/ }).click();
    const g = gids(page);
    await expect(g.locator('.gidslinks a[href="https://github.com/BasHoogstra/Thuisplanner/pull/9"]')).toHaveText(/PR #9 op GitHub/);
    await expect(g.locator(".akkoordnoot")).toContainText("geven nooit een akkoord");
    await g.getByRole("button", { name: /Gedaan, volgende stap/ }).click();
    await g.getByRole("button", { name: /Gedaan, laatste stap/ }).click();
    await expect(g.locator("#gids-titel")).toHaveText("Klaar");
    const w = (await writes(page)).filter((x) => x.pad === "wacht/merge-9").pop();
    expect(w.data.gemeld_gereed).toBe(true);
    expect(Object.keys(w.data.voortgang.stappen).sort()).toEqual(["m1", "m2"]);
    await g.getByRole("button", { name: "Terug naar het bord" }).click();
    await expect(page.locator("#dagtitel")).toHaveText("5 acties wachten op jou");
  });

  test("ik kom er niet uit: vraag met routering naar de sessie; het antwoord staat bij dezelfde stap", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij/ }).click();
    const g = gids(page);
    await g.locator(".gidsstap.huidig summary").filter({ hasText: "Ik kom er niet uit" }).click();
    await expect(g.locator(".gidsstap.huidig .hulpblok")).toContainText("naar Bouwsessie A");
    await g.locator(".gidsstap.huidig textarea.hulptekst").fill("Ik zie geen tabblad Production.");
    await g.getByRole("button", { name: "Verstuur vraag" }).click();
    await expect(page.locator("#toast")).toContainText("Vraag verstuurd naar Bouwsessie A");
    const w = (await writes(page)).find((x) => x.pad.startsWith("inbox/"));
    expect(w.data).toMatchObject({ soort: "hulpvraag", actie_id: "pushproef-vars", stap_id: "v1", sessie: "Bouwsessie A",
      sessie_id: "local_00000000-0000-4000-8000-00000000000a", tekst: "Ik zie geen tabblad Production.", status: "nieuw" });
    await expect(g.locator(".gidsstap.huidig .hulpvraag")).toContainText("Nog geen antwoord");
    await expect(kaart(page, "pushproef-vars")).toContainText("Vraag loopt");
    // de regie zet het antwoord van de sessie terug
    await page.evaluate((pad) => window.__zetDoc(pad, { status: "klaar", antwoord: "Kies bovenaan ‘Production’ naast ‘Preview’.", beantwoord_door: "Bouwsessie A", bijgewerkt: new Date().toISOString() }), w.pad);
    await expect(g.locator(".gidsstap.huidig .hulpantwoord")).toContainText("Kies bovenaan ‘Production’");
    await expect(g.locator(".gidsstap.huidig .hulpantwoord")).toContainText("Antwoord van Bouwsessie A");
  });

  test("bundel: de begeleider loopt de drie notitiebesluiten achter elkaar door", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await page.locator('#p-vandaag [data-id="bundel:Notities NT1–NT9"]').getByRole("button", { name: "Handel de bundel af" }).click();
    const g = gids(page);
    await expect(g.locator(".bundelkop")).toContainText("Notities NT1–NT9");
    await expect(g.locator("#gids-teller")).toContainText("Actie 1 van 3");
    await g.getByRole("button", { name: "Advies: ja, januari" }).click();
    const w = (await writes(page)).find((x) => x.pad === "wacht/nt-1");
    expect(w.data.antwoord).toBe("NT1, NT2, NT9: ja, januari.");
    // beantwoord = loopt; de begeleider gaat door naar de volgende uit de bundel
    await expect(g.locator("#gids-teller")).toContainText("Actie 1 van 2");
    await expect(g.locator("#gids-titel")).toHaveText("Notities 2 van 3: pinnen en delen");
  });

  test("geheimen: niet tonen op de kaart en niet versturen via inbox of hulpvraag", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    const k = page.locator('[data-id="w:token-tekst"]').first();
    await expect(k).toContainText("[verborgen: lijkt op een geheime sleutel]");
    expect(await page.locator("body").innerText()).not.toContain(NEP_TOKEN);
    await page.locator("#inbox-tekst").fill("Mijn token is " + NEP_TOKEN);
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("lijkt een sleutel, token of wachtwoord");
    await page.locator("#inbox-tekst").fill("SUPABASE_SERVICE_ROLE_KEY=abc123def456ghi789jkl");
    await page.locator("#inbox-verstuur").click();
    await expect(page.locator("#inbox-status")).toContainText("lijkt een sleutel");
    await kaart(page, "merge-9").getByRole("button", { name: /Begeleid mij/ }).click();
    await gids(page).locator(".gidsstap.huidig summary").click();
    await gids(page).locator("textarea.hulptekst").fill("Hier is mijn wachtwoord: PASSWORD=Geheim12345678901");
    await gids(page).getByRole("button", { name: "Verstuur vraag" }).click();
    await expect(gids(page).locator(".hulpblok .inbox-status")).toContainText("lijkt een sleutel");
    expect((await writes(page)).filter((x) => x.pad.startsWith("inbox/"))).toEqual([]);
    // een publieke sleutel of gewone tekst blokkeert niet
    await gids(page).locator("textarea.hulptekst").fill("VITE_VAPID_PUBLIC_KEY staat er al; wat nu?");
    await gids(page).getByRole("button", { name: "Verstuur vraag" }).click();
    await expect(page.locator("#toast")).toContainText("Vraag verstuurd");
  });

  test("acceptatietests: stap voor stap, uitslag en hulpvraag bij de test, positie bewaard", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture(), hash: "#testen" });
    await page.locator("#test-gids").click();
    const g = gids(page);
    await expect(g.locator("#gids-titel")).toHaveText("Acceptatietests");
    await expect(g.locator("#gids-teller")).toHaveText("test 1 van 2 · 0 afgerond");
    await g.getByRole("button", { name: "Beide akkoord" }).click();
    await expect(g.locator("#gids-teller")).toHaveText("test 1 van 2 · 1 afgerond");
    await g.getByRole("button", { name: "Volgende test →" }).click();
    await expect(g.locator(".testkaart")).toContainText("Melding ontvangen");
    await g.locator("summary").filter({ hasText: "Ik kom er niet uit" }).click();
    await g.locator("textarea.hulptekst").fill("Er komt geen melding.");
    await g.getByRole("button", { name: "Verstuur vraag" }).click();
    const w = (await writes(page)).find((x) => x.pad.startsWith("inbox/"));
    expect(w.data).toMatchObject({ soort: "hulpvraag", actie_id: "test:t2" });
    await g.getByRole("button", { name: "Sluiten", exact: true }).click();
    await expect(page.locator("#test-gids")).toContainText("Verder met de tests (1 open)");
    await page.locator("#test-gids").click();
    await expect(g.locator(".testkaart")).toContainText("Melding ontvangen");
  });

  test("Codex #88: ongedaan maken na de laatste stap zet de actie én de stap terug", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "merge-9").getByRole("button", { name: /Begeleid mij/ }).click();
    const g = gids(page);
    await g.getByRole("button", { name: /Gedaan, volgende stap/ }).click();
    await g.getByRole("button", { name: /Gedaan, laatste stap/ }).click();
    await expect(g.locator("#gids-titel")).toHaveText("Klaar");
    await page.locator("#toast-knop").click();
    const w = (await writes(page)).filter((x) => x.pad === "wacht/merge-9").pop();
    expect(w.data.gemeld_gereed).toBe(false);
    expect(Object.keys(w.data.voortgang.stappen)).toEqual(["m1"]);
    await g.getByRole("button", { name: "Sluiten" }).first().click();
    await expect(page.locator("#dagtitel")).toHaveText("6 acties wachten op jou");
    await expect(kaart(page, "merge-9").getByRole("button", { name: "Verder bij stap 2 van 2" })).toBeVisible();
  });

  test("Codex #88: mislukt opslaan houdt je bij dezelfde stap", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture(), opties: { schrijfFout: "unavailable" } });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij/ }).click();
    await gids(page).getByRole("button", { name: /Gedaan, volgende stap/ }).click();
    await expect(page.locator("#toast")).toContainText("de stap staat nog open");
    await expect(gids(page).locator("#gids-teller")).toHaveText("stap 1 van 3");
    await expect(gids(page).locator(".gidsstap.huidig .stappil")).toHaveText("Open");
  });

  test("Codex #88: een eigen antwoord in de begeleider gaat door naar de volgende bundelactie", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await page.locator('#p-vandaag [data-id="bundel:Notities NT1–NT9"]').getByRole("button", { name: "Handel de bundel af" }).click();
    const g = gids(page);
    await g.locator("textarea.antwoordtekst").fill("Eerst met Sanne overleggen.");
    await g.getByRole("button", { name: "Verstuur", exact: true }).click();
    await expect(g.locator("#gids-titel")).toHaveText("Notities 2 van 3: pinnen en delen");
    expect((await writes(page)).find((x) => x.pad === "wacht/nt-1").data.antwoord).toBe("Eerst met Sanne overleggen.");
  });

  test("Codex #88: zoeken vindt een actie binnen een bundel", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await page.keyboard.press("Control+k");
    await page.locator("#zoekveld").fill("pinnen en delen");
    await page.locator("#zoek li button").filter({ hasText: "pinnen en delen" }).first().click();
    await expect(page.locator('#p-vandaag [data-id="w:nt-2"]')).toBeInViewport();
  });

  test("Codex #88: een opgeslagen testopmerking blokkeert de testbegeleider niet", async ({ page }) => {
    const f = scenarioFixture(); f.acceptatie.t1.opmerking = "Al opgeslagen opmerking.";
    await openBord(page, { fixture: f, hash: "#testen" });
    await page.locator("#test-gids").click();
    const g = gids(page);
    await expect(g.locator(".testkaart")).toContainText("Inloggen op de iPhone");
    await g.getByRole("button", { name: "Volgende test →" }).click();
    await expect(g.locator(".testkaart")).toContainText("Melding ontvangen");
  });

  test("Codex #101: invoer tijdens een trage verzending blijft staan; alleen wat is meegegaan verdwijnt", async ({ page }) => {
    const fouten = await openBord(page, { fixture: scenarioFixture(), opties: { uploadWacht: true } });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij/ }).click();
    const g = gids(page);
    const blok = g.locator(".gidsstap.huidig .hulpblok");
    const ta = blok.locator("textarea.hulptekst");
    const status = blok.locator(".inbox-status");
    const plak = (naam) => ta.evaluate((t, naam) => {
      const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], naam, { type: "image/png" }));
      t.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, naam);
    await blok.locator("summary").click();
    await ta.fill("Vraag A");
    await plak("a.png");
    await expect(status).toHaveText("Schermafdruk toegevoegd (1).");
    await blok.getByRole("button", { name: "Verstuur vraag" }).click();
    await expect(status).toHaveText("Schermafdruk uploaden…");
    await expect.poll(() => page.evaluate(() => window.__uploadsWachtend())).toBe(1);
    // tijdens het uploaden: een tweede schermafdruk plakken en de tekst aanpassen
    await plak("b.png");
    await ta.fill("Vraag B");
    await page.evaluate(() => window.__laatUploadsGaan());
    await expect.poll(async () => (await writes(page)).filter((w) => w.pad?.startsWith("inbox/")).length).toBe(1);
    const eerste = (await writes(page)).find((w) => w.pad?.startsWith("inbox/"));
    expect(eerste.data.tekst).toBe("Vraag A");
    expect((await writes(page)).filter((w) => w.op === "upload")).toHaveLength(1);
    // de nieuwe invoer staat er nog, het formulier blijft open en telt alleen de nieuwe schermafdruk
    await expect(ta).toHaveValue("Vraag B");
    await expect(blok).toHaveAttribute("open", "");
    await expect(status).toHaveText("Schermafdruk toegevoegd (1).");
    // de tweede vraag gaat met alleen de tweede schermafdruk; daarna is het formulier leeg en dicht
    await blok.getByRole("button", { name: "Verstuur vraag" }).click();
    await expect.poll(() => page.evaluate(() => window.__uploadsWachtend())).toBe(1);
    await page.evaluate(() => window.__laatUploadsGaan());
    await expect.poll(async () => (await writes(page)).filter((w) => w.pad?.startsWith("inbox/")).length).toBe(2);
    const tweede = (await writes(page)).filter((w) => w.pad?.startsWith("inbox/"))[1];
    expect(tweede.data.tekst).toBe("Vraag B");
    expect((await writes(page)).filter((w) => w.op === "upload")).toHaveLength(2);
    await expect(ta).toHaveValue("");
    await expect(blok).not.toHaveAttribute("open", "");
    expect(fouten).toEqual([]);
  });

  test("Codex #88: een niet-verstuurde hulpvraag blokkeert na sluiten het bord en een andere actie niet", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij/ }).click();
    await gids(page).locator(".gidsstap.huidig summary").click();
    await gids(page).locator("textarea.hulptekst").fill("Half getypte vraag");
    await gids(page).getByRole("button", { name: "Sluiten" }).first().click();
    await page.evaluate(() => window.__zetDoc("wacht/merge-9", { wat: "Merge #9: nieuwe titel van de regie" }));
    await expect(kaart(page, "merge-9")).toContainText("nieuwe titel van de regie");
    await kaart(page, "merge-9").getByRole("button", { name: /Begeleid mij/ }).click();
    await expect(gids(page).locator("#gids-titel")).toHaveText("Merge #9: nieuwe titel van de regie");
  });

  test("Codex #88: mislukt opslaan van een bundelantwoord laat die actie in de bundel", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture(), opties: { schrijfFout: "revoked", schrijfVertraging: 1500 } });
    await page.locator('#p-vandaag [data-id="bundel:Notities NT1–NT9"]').getByRole("button", { name: "Handel de bundel af" }).click();
    const g = gids(page);
    await g.getByRole("button", { name: "Advies: ja, januari" }).click();
    // optimistisch door naar de volgende actie terwijl het opslaan nog loopt
    await expect(g.locator("#gids-teller")).toContainText("Actie 1 van 2");
    await expect(page.locator("#toast")).toContainText("Niet opgeslagen");
    await expect(g.locator("#gids-teller")).toContainText("Actie 2 van 3");
    await g.getByRole("button", { name: /Vorige/ }).click();
    await expect(g.locator("#gids-titel")).toHaveText("Notities 1 van 3: bouwen en wanneer");
  });

  test("Codex #88: met getypte tekst blijft de begeleider op dezelfde stap", async ({ page }) => {
    await openBord(page, { fixture: scenarioFixture() });
    await kaart(page, "pushproef-vars").getByRole("button", { name: /Begeleid mij/ }).click();
    const g = gids(page);
    await g.locator(".gidsstap.huidig summary").click();
    await g.locator("textarea.hulptekst").fill("Nog niet verstuurd");
    await g.getByRole("button", { name: "Volgende stap →" }).click();
    await g.getByRole("button", { name: "Volgende stap →" }).click();
    await expect(page.locator("#toast")).toContainText("Verstuur of wis eerst");
    await g.locator("textarea.hulptekst").fill("");
    await g.getByRole("button", { name: "Volgende stap →" }).click();
    await expect(g.locator("#gids-teller")).toHaveText("stap 2 van 3");
  });
});
