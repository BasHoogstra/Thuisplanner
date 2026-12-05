/* Fictieve praktijkscenario's voor de actiebegeleider (P1). Ze volgen de vorm van echte acties (pushproef met
   Pages-variabelen, een merge, een bundel productbesluiten), maar alle waarden zijn verzonnen: de repository is openbaar. */
import { maakFixture } from "./fixture.mjs";

/** Een nep-token met de vorm van een GitHub-token (gh + p_ + 36 tekens). */
export const NEP_TOKEN = ["gh", "p_", "Q".repeat(20), "7".repeat(16)].join("");

export function scenarioFixture(nu = new Date()) {
  const f = maakFixture(nu);
  const iso = (uren) => new Date(nu.getTime() + uren * 36e5).toISOString();
  const dag = (dagen) => iso(dagen * 24).slice(0, 10);
  // Alleen de scenario's: de standaard testacties eruit, zodat de lijst overzichtelijk blijft.
  f.wacht = {
    "pushproef-vars": {
      wat: "Pushproef: twee Pages-variabelen zetten en opnieuw uitrollen", soort: "Actie Bas", status: "open", prioriteit: 1,
      uiterlijk_iso: dag(1), van: "Bouwsessie A", sessie_id: "local_00000000-0000-4000-8000-00000000000a",
      waarom: "Zonder deze variabelen bouwt staging de pushproef niet mee.",
      waar: "Cloudflare → Workers & Pages → testproject → Settings → Variables and secrets → Production.",
      geverifieerd_iso: iso(-0.3), bijgewerkt: iso(-1),
      links: [{ naam: "Cloudflare: variabelen", url: "https://dash.cloudflare.com/" }],
      stappen: [
        { id: "v1", titel: "Open de variabelen van het Pages-project", link: "https://dash.cloudflare.com/", link_tekst: "Naar de Pages-variabelen",
          uitleg: "Kies het tabblad Production. Laat de variabelen die er al staan ongemoeid.", waar: "Settings → Variables and secrets" },
        { id: "v2", titel: "Voeg de twee variabelen toe als tekst", uitleg: "Type: tekst (geen secret nodig). Plak naam en waarde precies zoals hieronder.",
          waarden: [{ label: "Naam 1", waarde: "VITE_PUSHPROEF" }, { label: "Waarde 1", waarde: "1" },
            { label: "Naam 2", waarde: "VITE_VAPID_PUBLIC_KEY" }, { label: "Waarde 2", waarde: "BFAKE-publieke-testsleutel-0000" },
            { label: "Privésleutel", geheim: true, bron: "je wachtwoordkluis (alleen in de server-instelling, nooit hier)" }] },
        { id: "v3", titel: "Rol opnieuw uit", uitleg: "Deployments → bovenste uitrol → Retry deployment.", controle: "regie",
          controle_tekst: "de regie controleert of de nieuwe uitrol groen is en de pushproef meebouwt." },
      ],
    },
    "merge-9": {
      wat: "Merge #9: tests werken weer op Windows", soort: "Akkoord", status: "open", prioriteit: 2, uiterlijk_iso: dag(2),
      van: "Bouwsessie B", waarom: "Daarna draaien de tests op elke laptop.", waar: "GitHub → PR #9", bijgewerkt: iso(-2),
      geverifieerd_iso: iso(-30),
      stappen: [
        { id: "m1", titel: "Controleer dat de CI groen is", uitleg: "Onderaan de PR staan alle checks met een groen vinkje." },
        { id: "m2", titel: "Merge de PR", uitleg: "Klik ‘Ready for review’ en daarna ‘Merge pull request’ → ‘Confirm merge’." },
      ],
    },
    "nt-1": {
      wat: "Notities 1 van 3: bouwen en wanneer", vraag: "NT1, NT2, NT9: bouwen we het, wanneer en in welke stappen?", soort: "Besluit", status: "open",
      prioriteit: 5, bundel: "Notities NT1–NT9", waarom: "Testreden 1.", advies: "Ja, in januari.",
      keuzes: [{ label: "Advies: ja, januari", tekst: "NT1, NT2, NT9: ja, januari.", advies: true }, { label: "Niet bouwen", tekst: "Niet bouwen." }], bijgewerkt: iso(-3),
    },
    "nt-2": {
      wat: "Notities 2 van 3: pinnen en delen", soort: "Besluit", status: "open", prioriteit: 5, bundel: "Notities NT1–NT9", waarom: "Testreden 2.",
      keuzes: [{ label: "Advies: gedeeld", tekst: "NT3–NT5: gedeeld.", advies: true }], bijgewerkt: iso(-3),
    },
    "nt-3": {
      wat: "Notities 3 van 3: bestaande velden", soort: "Besluit", status: "open", prioriteit: 5, bundel: "Notities NT1–NT9", waarom: "Testreden 3.",
      keuzes: [{ label: "Advies: behouden", tekst: "NT6–NT8: behouden.", advies: true }], bijgewerkt: iso(-3),
    },
    "token-tekst": {
      wat: "Tekst met een geheim erin", soort: "Actie Bas", status: "open", prioriteit: 7, bijgewerkt: iso(-3),
      // opgebouwd tijdens de test, zodat er geen tokenvormige tekst in de repository staat
      stuur_tekst: "Gebruik " + NEP_TOKEN + " in de instelling",
    },
    "niet-meer-nodig": { wat: "Oude actie die vervallen is", soort: "Actie Bas", status: "open", prioriteit: 1, actueel: false, bijgewerkt: iso(-50) },
    "verlopen": { wat: "Actie met verlopen geldigheid", soort: "Actie Bas", status: "open", prioriteit: 1, vervalt_iso: iso(-1), bijgewerkt: iso(-50) },
  };
  f.inbox = {};
  f.acceptatie = {
    t1: { nr: "E1", titel: "Inloggen op de iPhone", groep: "Test E", bas_doet: "Log in op de iPhone", sanne_doet: "Log in op haar telefoon", verwacht: "Beiden zijn ingelogd", wanneer: "nu", volgorde: 1 },
    t2: { nr: "E2", titel: "Melding ontvangen", groep: "Test E", bas_doet: "Zet een taak op morgen", verwacht: "Er komt een melding", wanneer: "nu", volgorde: 2 },
  };
  return f;
}
