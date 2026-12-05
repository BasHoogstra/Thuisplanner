/* Fictieve testset voor het regiebord (de repository is openbaar: hier staan nooit echte bordgegevens).
   Datums zijn relatief aan `nu`, zodat de tests elke dag hetzelfde gedrag zien. */
export function maakFixture(nu = new Date()) {
  const iso = (uren) => new Date(nu.getTime() + uren * 36e5).toISOString();
  /* lokale kalenderdag, net als het bord (dagenTot); UTC zou rond middernacht een dag verschuiven */
  const dag = (dagen) => { const d = new Date(nu.getTime() + dagen * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  return {
    meta: {
      stand: {
        beta_datum: "1 maart", beta_iso: iso(24 * 20), schema: "krap", bijgewerkt_iso: iso(-1),
        dag_samenvatting: "Testsamenvatting: twee pakketten gemerged, één besluit open.",
        schema_toelichting: "Haalbaar met weinig speling.",
        schema_redenen: [{ niveau: "ok", tekst: "Kern gebouwd." }, { niveau: "let", tekst: "Testronde nog niet groen." }],
        telefoon: [{ fase: "review", titel: "Voorbeeldfunctie op je telefoon", wanneer: "volgende week", wat: "Een testregel." }],
        staging: "abc1234",
      },
      regie: { actief_iso: iso(-0.2), ronde: "inbox" },
      sessies: { bijgewerkt: iso(-0.5), lijst: [
        { nr: "Regie", titel: "Regiesessie (test)", status: "actief", bezig: "Inbox verwerken", sessie_link: "claude://claude.ai/epitaxy/local_00000000-0000-4000-8000-000000000001" },
        { nr: "A1", titel: "Bouwsessie A (test)", status: "wacht op jou", bezig: "Merge-akkoord voor #1" },
        { nr: "B1", titel: "Bouwsessie B (test)", status: "bezig", bezig: "Formulier bouwen" },
      ] },
    },
    wacht: {
      "besluit-kleur": {
        wat: "Kleurkeuze voor de knop", vraag: "Welke kleur krijgt de knop?", soort: "Besluit", status: "open", prioriteit: 1,
        uiterlijk_iso: dag(0), sinds: "vandaag", van: "Bouwsessie A", advies: "Groen past bij de huisstijl.",
        keuzes: [{ label: "Groen", tekst: "Groen, zoals geadviseerd.", advies: true }, { label: "Blauw", tekst: "Blauw." }],
        sessie_id: "local_00000000-0000-4000-8000-000000000002", bijgewerkt: iso(-2),
      },
      "akkoord-merge": {
        wat: "Merge van #1", actie: "Merge #1 op GitHub", soort: "Akkoord", status: "open", prioriteit: 2, link: "https://github.com/",
        link_tekst: "Open PR", uiterlijk_iso: dag(1), sinds: "gisteren", van: "Bouwsessie A", bijgewerkt: iso(-3),
      },
      "actie-instelling": {
        wat: "Zet een instelling aan in het dashboard", actie: "Instelling aanzetten", soort: "Actie Bas", status: "open", prioriteit: 3,
        uiterlijk_iso: dag(5), sinds: "gisteren", van: "Regie", waar: "In het dashboard", stuur_tekst: "Instelling staat aan", bijgewerkt: iso(-30),
      },
      // akkoord mét keuzes en een te laag niveau: moet tóch "Jouw besluit" blijven, zonder antwoordknoppen
      "akkoord-keuzes": {
        wat: "Uitrol naar productie", soort: "Akkoord (uitrol)", niveau: "een_klik", status: "open", prioriteit: 6,
        keuzes: [{ label: "Ja", tekst: "Ja, uitrollen." }], advies: "Uitrollen", bijgewerkt: iso(-4),
      },
      "lopend": { wat: "Uitrol staging", soort: "Akkoord (uitrol)", status: "open", stap: "uitvoering", loopt_tekst: "loopt nu", prioriteit: 2, bijgewerkt: iso(-1) },
      "kosten-open": { wat: "Extra opslag (€5 per maand)?", soort: "Kosten", status: "open", prioriteit: 4, uiterlijk_iso: dag(10), bijgewerkt: iso(-5) },
      "kosten-besloten": { wat: "Databaseabonnement", soort: "Kosten", status: "afgehandeld", besluit: "Akkoord, maandelijks.", besloten_op: iso(-48), bijgewerkt: iso(-48) },
      "oud-besluit": { wat: "Naam van het testscherm", soort: "Productbeslissing", status: "afgehandeld", besluit: "Overzicht", besloten_op: iso(-72), sinds: "vorige week" },
    },
    pakketten: {
      "app-1": { naam: "Formulier (test)", fase: "ontwikkeling", kort: "In bouw", bijgewerkt: iso(-2) },
      "app-2": { naam: "Agenda (test)", fase: "review", kort: "Wacht op review", wacht_op: "Jouw review van #1", bijgewerkt: iso(-5) },
      "app-3": { naam: "Oude stap (test)", fase: "test", kort: "Stilgevallen", bijgewerkt: iso(-24 * 5) },
      "app-5": { naam: "Koppeling (test)", fase: "ontwikkeling", kort: "Vast", wacht_op: "Externe partij levert sleutel", bijgewerkt: iso(-80) },
      "app-4": { naam: "Inloggen (test)", fase: "live", kort: "Klaar", bijgewerkt: iso(-50) },
      "rb-1": { naam: "Regiebord 1 · Besluiten (test)", spoor: "Regiebord", fase: "live", kort: "Werkt", bijgewerkt: iso(-10) },
      "rb-2": { naam: "Regiebord 2 · Zoeken (test)", spoor: "Regiebord", fase: "gepland", kort: "Gepland", bijgewerkt: iso(-10) },
    },
    speerpunten: { s1: { naam: "Speerpunt (test)", fase: "ontwikkeling", volgorde: 1, bijgewerkt: iso(-4) } },
    historie: {
      h1: { titel: "PR #1 gemerged (test)", soort: "afgerond", datum: iso(-0.1) },
      h2: { titel: "Besluit: testnaam vastgesteld", soort: "besluit", datum: iso(-30) },
      h3: { titel: "Uitgerold naar staging (test)", soort: "uitrol", datum: iso(-60) },
    },
    mijlpalen: {
      m1: { titel: "Testmijlpaal", datum_iso: dag(7), datum_tekst: dag(7), status: "krap", toelichting: "Krappe planning.", afhankelijk: "Formulier" },
      m2: { titel: "Lancering (test)", datum_iso: dag(90), status: "gepland" },
    },
    migraties: { m1: { nummer: "20260101000000", naam: "testtabel", branch: "test", stand: "online" } },
    inbox: {
      i1: { tekst: "Kun je de testknop groter maken?", status: "doorgezet", sleutel: "kx-1", verstuurd_op: iso(-1), bijgewerkt: iso(-0.5), bijlagen: [],
        onderdelen: [{ sessie: "Bouwsessie B", status: "doorgezet", tekst: "Knop vergroten" }] },
      i2: { tekst: "Oud bericht dat klaar is", status: "klaar", sleutel: "kx-2", verstuurd_op: iso(-50), bijgewerkt: iso(-40), bijlagen: [], terugkoppeling: "Gedaan." },
    },
    acceptatie: {
      t1: { nr: "1.1", titel: "Testscherm opent", groep: "Basis", bas_doet: "Open de app", sanne_doet: "Open de app", verwacht: "Het scherm opent", wanneer: "nu", volgorde: 1 },
      t2: { nr: "1.2", titel: "Na uitrol testen", groep: "Basis", bas_doet: "Iets", verwacht: "Werkt", wanneer: "na_uitrol", volgorde: 2 },
    },
    regietijd: { [dag(-1) + "_ander"]: { dag: dag(-1), seconden: 600, apparaat: "computer" } },
  };
}
