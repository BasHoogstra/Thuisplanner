/* Vragen aan Bas (13 dec): een beantwoorde vraag verdwijnt meteen uit 'Vraag aan jou', staat op 'Beantwoord' / onder
   'Wacht op anderen' tot de regie hem afsluit, gaat dan naar de historie en komt niet terug door verversen of herstarten.
   Alleen een nieuwe vraag van de regie (vraag_op later dan het antwoord) zet hem weer open. Fictieve testset. */
import { test, expect } from "@playwright/test";
import { openBord } from "./bord.mjs";
import { maakFixture } from "./fixture.mjs";

const writes = (page) => page.evaluate(() => window.__writes);
const uur = (n) => new Date(Date.now() + n * 36e5).toISOString();
const kaart = (page, id) => page.locator(`#sec-inbox [data-id="i:${id}"]`).first();

test.describe("vragen aan jou", () => {
  test("inbox: antwoorden sluit de vraag meteen; de regie sluit af en hij gaat naar de historie", async ({ page }) => {
    const f = maakFixture();
    f.inbox.q1 = { tekst: "Hoe vaak controleert de regie de inbox?", status: "vraag", vraag: "Elke 5 of elke 10 minuten?", sleutel: "kq-1",
      verstuurd_op: uur(-48), bijgewerkt: uur(-47), bijlagen: [] };
    const fouten = await openBord(page, { fixture: f });
    await expect(page.locator("#n-inbox")).toContainText("1 vraag aan jou");
    const q = kaart(page, "q1");
    await expect(q.locator(".vraag")).toContainText("Elke 5 of elke 10 minuten?");
    await q.getByRole("button", { name: "Beantwoorden" }).click();
    const ta = page.locator("#inbox-tekst");
    await expect(ta).toHaveValue(/^Antwoord op mijn bericht van .*\("Hoe vaak controleert de regie de inbox\?…"\): $/);
    await ta.press("End");
    await ta.pressSequentially("Elke 5 minuten");
    await page.locator("#inbox-verstuur").click();
    // het antwoordbericht is gekoppeld aan de vraag, en de vraag zelf krijgt beantwoord_op
    await expect.poll(async () => (await writes(page)).find((w) => w.op === "set" && w.pad.startsWith("inbox/") && w.data.antwoord_op_bericht === "q1")?.data.soort).toBe("antwoord");
    await expect.poll(async () => (await writes(page)).find((w) => w.op === "update" && w.pad === "inbox/q1")?.data.laatste_antwoord).toBe("Elke 5 minuten");
    // direct uit 'Vraag aan jou': status Beantwoord, met het antwoord erbij
    await expect(q.locator(".pil")).toHaveText("Beantwoord");
    await expect(q.locator(".vraag")).toHaveCount(0);
    await expect(q.locator(".beantwoord")).toContainText("Elke 5 minuten");
    await expect(page.locator("#n-inbox")).not.toContainText("vraag aan jou");
    // de regie verwerkt het en sluit af: naar de historie
    await page.evaluate(() => window.__zetDoc("inbox/q1", { status: "klaar", terugkoppeling: "Verwerkt: elke 5 minuten." }));
    await expect(page.locator('#inbox-lijst [data-id="i:q1"]')).toHaveCount(0);
    await expect(page.locator('#inbox-ouder [data-id="i:q1"]')).toHaveCount(1);
    expect(fouten).toEqual([]);
  });

  test("inbox: na verversen of herstarten blijven beantwoorde vragen dicht; alleen een nieuwe vraag gaat weer open", async ({ page }) => {
    const f = maakFixture();
    const vraag = (tekst, extra = {}) => ({ tekst, status: "vraag", vraag: "Akkoord?", sleutel: "k-" + tekst.length, verstuurd_op: uur(-300), bijgewerkt: uur(-299), bijlagen: [], ...extra });
    // a: beantwoord_op op de vraag zelf
    f.inbox.a = vraag("Vraag A over de planning", { beantwoord_op: uur(-200), laatste_antwoord: "Ja" });
    // b: een gekoppeld antwoordbericht
    f.inbox.b = vraag("Vraag B over de kosten");
    f.inbox.b_antw = { tekst: "Antwoord: ja", soort: "antwoord", antwoord_op_bericht: "b", status: "doorgezet", sleutel: "kb", verstuurd_op: uur(-100), bijlagen: [] };
    // c: een antwoord zoals Bas vóór 13 dec antwoordde (losse tekst met het begin van de vraag)
    f.inbox.c = vraag("Automatische reviews zijn ingesteld voor het project, controleer de werking");
    f.inbox.c_antw = { tekst: 'Antwoord op mijn bericht van 30 nov 10:32 ("Automatische reviews zijn ingesteld voor het project, contro…"): Akkoord',
      status: "doorgezet", sleutel: "kc", verstuurd_op: uur(-90), bijlagen: [] };
    // d: beantwoord, maar daarna stelde de regie op dezelfde kaart een nieuwe vraag
    f.inbox.d = vraag("Vraag D over de startdatum", { beantwoord_op: uur(-200), vraag: "Welke datum precies?", vraag_op: uur(-10) });
    // e (Codex #105): zelfde begin als c, maar pas ná het oude antwoord gesteld: dat antwoord telt niet voor e
    f.inbox.e = vraag("Automatische reviews zijn ingesteld voor het project, controleer de werking opnieuw", { verstuurd_op: uur(-50), bijgewerkt: uur(-50) });
    await openBord(page, { fixture: f });
    await expect(page.locator("#n-inbox")).toContainText("2 vragen aan jou");
    await expect(kaart(page, "e").locator(".vraag")).toContainText("Akkoord?");
    for (const id of ["a", "b", "c"]) {
      await expect(kaart(page, id).locator(".vraag")).toHaveCount(0);
      await expect(kaart(page, id).locator(".pil").first()).toHaveText("Beantwoord");
    }
    await expect(kaart(page, "d").locator(".vraag")).toContainText("Welke datum precies?");
  });

  test("wacht: een verwerkt antwoord komt niet terug als vraag; alleen een nieuwe vraag zet de kaart weer open", async ({ page }) => {
    const f = maakFixture();
    const besluit = (extra) => ({ wat: "Testbesluit", soort: "Besluit", status: "open", prioriteit: 1, van: "Bouwsessie A", bijgewerkt: uur(-50),
      keuzes: [{ label: "Ja", tekst: "Ja.", advies: true }, { label: "Nee", tekst: "Nee." }], sessie_id: "local_00000000-0000-4000-8000-000000000002", ...extra });
    f.wacht["verwerkt"] = besluit({ wat: "Al beantwoord besluit", antwoord: "Ja.", antwoord_op: uur(-40), antwoord_verwerkt: true });
    f.wacht["opnieuw"] = besluit({ wat: "Besluit met nieuwe vraag", antwoord: "Ja.", antwoord_op: uur(-40), antwoord_verwerkt: true, vraag_op: uur(-5) });
    // Codex #105: ook als de kaart al in uitvoering staat, gaat een nieuwe vraag voor
    f.wacht["uitv"] = besluit({ wat: "Besluit in uitvoering met nieuwe vraag", antwoord: "Ja.", antwoord_op: uur(-40), antwoord_verwerkt: true, stap: "uitvoering", vraag_op: uur(-5), prioriteit: 2 });
    await openBord(page, { fixture: f });
    await expect(page.locator('#p-vandaag [data-id="w:verwerkt"]')).toHaveCount(0);
    await page.locator("#loopt-blok > summary").click();
    const l = page.locator('#loopt [data-id="l:verwerkt"]');
    await expect(l).toContainText("doorgestuurd naar de sessie");
    await expect(l.getByRole("button", { name: "Antwoord intrekken" })).toHaveCount(0);
    await expect(page.locator('#p-vandaag [data-id="w:uitv"]')).toHaveCount(1); // weer een open actie (staat lager in de lijst)
    await expect(page.locator('#loopt [data-id="l:uitv"]')).toHaveCount(0);
    const ja = page.locator('#aandacht [data-id="w:opnieuw"], #todo [data-id="w:opnieuw"]').first().getByRole("button", { name: /Ja/ }).first();
    await expect(ja).toBeVisible();
    // Codex #105: hetzelfde antwoord op de vervolgvraag wordt wél opnieuw opgeslagen (nieuw tijdstip, nog niet verwerkt)
    await ja.click();
    await expect.poll(async () => (await writes(page)).find((w) => w.op === "update" && w.pad === "wacht/opnieuw")?.data).toMatchObject({ antwoord: "Ja.", antwoord_verwerkt: false });
    await expect(page.locator('#p-vandaag [data-id="w:opnieuw"]')).toHaveCount(0);
  });

  test("inbox: hetzelfde antwoord op een vervolgvraag wordt verstuurd, en een andere 'Beantwoorden' tijdens het versturen verandert niets (Codex #105)", async ({ page }) => {
    const f = maakFixture();
    f.inbox.q1 = { tekst: "Hoe vaak controleert de regie de inbox?", status: "vraag", vraag: "Elke 5 of 10 minuten?", sleutel: "kq-1", verstuurd_op: uur(-48), bijgewerkt: uur(-47), bijlagen: [] };
    f.inbox.q2 = { tekst: "Een tweede vraag met een veel langer begin, zodat het voorvoegsel duidelijk langer wordt dan dat van de eerste", status: "vraag", vraag: "Akkoord?", sleutel: "kq-2", verstuurd_op: uur(-30), bijgewerkt: uur(-30), bijlagen: [] };
    const fouten = await openBord(page, { fixture: f });
    const antwoord = async () => {
      await kaart(page, "q1").getByRole("button", { name: "Beantwoorden" }).click();
      const ta = page.locator("#inbox-tekst"); await ta.press("End"); await ta.pressSequentially("Elke 5");
      // versturen, en direct daarna (tijdens het versturen) 'Beantwoorden' bij een andere vraag
      await page.evaluate(() => { document.getElementById("inbox-form").requestSubmit(); ANTWOORD_OP = { id: "q2", voorvoegsel: "x".repeat(400) }; });
    };
    const antwoorden = async () => (await writes(page)).filter((w) => w.op === "set" && w.data.antwoord_op_bericht === "q1");
    await antwoord();
    await expect.poll(async () => (await antwoorden()).length).toBe(1);
    await expect.poll(async () => (await writes(page)).filter((w) => w.op === "update" && w.pad === "inbox/q1").map((w) => w.data.laatste_antwoord)).toEqual(["Elke 5"]);
    // de regie stelt op hetzelfde bericht een vervolgvraag; Bas geeft hetzelfde antwoord
    await page.evaluate(() => window.__zetDoc("inbox/q1", { vraag: "Ook 's nachts?", vraag_op: new Date(Date.now() + 1000).toISOString() }));
    await expect(kaart(page, "q1").locator(".vraag")).toContainText("Ook 's nachts?");
    await page.waitForTimeout(1100);
    await antwoord();
    await expect.poll(async () => (await antwoorden()).length).toBe(2);
    await expect(page.locator("#inbox-status")).not.toContainText("staat al in de inbox");
    expect(fouten).toEqual([]);
  });

  test("historie toont kloktijden, geen getallen (Codex #105)", async ({ page }) => {
    await openBord(page);
    const tijden = await page.locator(".gebeurtenis .tijd").allTextContents();
    expect(tijden.length).toBeGreaterThan(0);
    for (const t of tijden) expect(t).toMatch(/^(\d{2}:\d{2})?$/);
  });

  test("twee verzendroutes tegelijk: de eerste die klaar is breekt de tweede niet (Codex #105)", async ({ page }) => {
    const fouten = await openBord(page);
    const uitslag = await page.evaluate(async () => {
      const een = naarInbox({ tekst: "Bericht een (test)" }, [], "k-een");
      INBOX_POGING = null; // zoals een andere verzending die intussen klaar is
      try { return typeof (await een); } catch (e) { return "fout: " + e.message; }
    });
    expect(uitslag).toBe("string");
    expect(fouten).toEqual([]);
  });

  test("wacht: de hele cyclus antwoorden, verwerken, afsluiten", async ({ page }) => {
    await openBord(page);
    const k = page.locator('#p-vandaag [data-id="w:besluit-kleur"]');
    await page.locator('#aandacht [data-id="w:besluit-kleur"]').getByRole("button", { name: /Blauw/ }).click();
    await expect(k).toHaveCount(0);
    // de regie stuurt het door: de vraag blijft weg (dit ging vóór 13 dec mis)
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { antwoord_verwerkt: true, stap: "uitvoering", loopt_tekst: "Doorgestuurd naar Bouwsessie A" }));
    await expect(k).toHaveCount(0);
    await expect(page.locator('#loopt [data-id="l:besluit-kleur"]')).toHaveCount(1);
    // de regie sluit af: weg uit 'Wacht op anderen'
    await page.evaluate(() => window.__zetDoc("wacht/besluit-kleur", { status: "afgehandeld", stap: "klaar" }));
    await expect(page.locator('#loopt [data-id="l:besluit-kleur"]')).toHaveCount(0);
    await expect(k).toHaveCount(0);
  });
});
