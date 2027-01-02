// C1: boodschappen vanzelf in een categorie (docs: het voorstel voor de centrale + en de boodschappen, K8 tot en met K12).
// Een pure functie, zonder netwerk en zonder AI: een vaste Nederlandse woordenlijst, alleen op hele woorden. Wat niet
// herkend wordt, komt onder Overig. De uitgebreide lijst met producten, merken en samenstellingen staat in
// categorie-woorden.ts.
//
// Toekomst (K12, nu niet gebouwd): categorieën hebben een vaste sleutel. Een correctie per product (C2) en later eigen
// categorieën en een looproute per winkel verwijzen naar die sleutel. De volgorde op het scherm komt daarom altijd uit
// categorieVolgorde(); nu de standaardvolgorde, later eventueel die van een winkel.

import { ACHTERDELEN, GEEN_SAMENSTELLING, GEEN_TYPFOUT, MERKEN, PRODUCTEN } from './categorie-woorden';

export type CategorieSleutel =
  | 'groente-fruit' | 'brood' | 'zuivel-eieren' | 'kaas-vleeswaren' | 'vlees-vis' | 'pasta-rijst-wereld' | 'ontbijt-beleg'
  | 'snoep-snacks' | 'dranken' | 'diepvries' | 'huishouden' | 'verzorging' | 'baby-kind' | 'huisdier' | 'overig';

export interface Categorie { sleutel: CategorieSleutel; naam: string }

/** De standaardvolgorde, ongeveer zoals een supermarkt is ingedeeld. Overig altijd als laatste. */
export const CATEGORIEEN: Categorie[] = [
  { sleutel: 'groente-fruit', naam: 'Groente & fruit' },
  { sleutel: 'brood', naam: 'Brood & bakkerij' },
  { sleutel: 'zuivel-eieren', naam: 'Zuivel & eieren' },
  { sleutel: 'kaas-vleeswaren', naam: 'Kaas & vleeswaren' },
  { sleutel: 'vlees-vis', naam: 'Vlees & vis' },
  { sleutel: 'pasta-rijst-wereld', naam: 'Pasta, rijst & wereldkeuken' },
  { sleutel: 'ontbijt-beleg', naam: 'Ontbijt & beleg' },
  { sleutel: 'snoep-snacks', naam: 'Snoep & snacks' },
  { sleutel: 'dranken', naam: 'Dranken' },
  { sleutel: 'diepvries', naam: 'Diepvries' },
  { sleutel: 'huishouden', naam: 'Huishouden' },
  { sleutel: 'verzorging', naam: 'Verzorging' },
  { sleutel: 'baby-kind', naam: 'Baby & kind' },
  { sleutel: 'huisdier', naam: 'Huisdier' },
  { sleutel: 'overig', naam: 'Overig' },
];

// Per categorie: woorden (enkelvoud of de gewone vorm). Meervoud en verkleinwoord worden afgeleid (zie vormen()).
const WOORDEN: Record<Exclude<CategorieSleutel, 'overig'>, string[]> = {
  'groente-fruit': ['appel', 'peer', 'banaan', 'sinaasappel', 'mandarijn', 'citroen', 'limoen', 'druif', 'aardbei', 'framboos',
    'blauwe bes', 'bes', 'kiwi', 'mango', 'ananas', 'meloen', 'watermeloen', 'perzik', 'nectarine', 'pruim', 'kers', 'avocado',
    'tomaat', 'cherrytomaat', 'snoeptomaat', 'komkommer', 'paprika', 'ui', 'rode ui', 'sjalot', 'knoflook', 'wortel', 'winterpeen', 'aardappel', 'krieltje',
    'sla', 'ijsbergsla', 'rucola', 'spinazie', 'andijvie', 'boerenkool', 'broccoli', 'bloemkool', 'courgette', 'aubergine',
    'champignon', 'paddenstoel', 'prei', 'selderij', 'bleekselderij', 'radijs', 'biet', 'rode biet', 'pompoen', 'mais',
    'sperzieboon', 'boon', 'doperwt', 'spruitje', 'witlof', 'venkel', 'gember', 'peterselie', 'basilicum', 'bieslook',
    'koriander', 'munt', 'groente', 'fruit', 'soepgroente', 'rauwkost'],
  brood: ['brood', 'bruinbrood', 'witbrood', 'volkorenbrood', 'stokbrood', 'pistolet', 'bolletje', 'broodje', 'croissant',
    'krentenbol', 'beschuit', 'cracker', 'knäckebröd', 'wrap', 'tortilla', 'pita', 'naan', 'taart', 'gebak', 'koek',
    'ontbijtkoek', 'cake', 'muffin', 'tompouce'],
  'zuivel-eieren': ['melk', 'halfvolle melk', 'volle melk', 'karnemelk', 'chocolademelk', 'yoghurt', 'kwark', 'vla', 'pap',
    'room', 'slagroom', 'kookroom', 'crème fraîche', 'creme fraiche', 'zure room', 'boter', 'roomboter', 'margarine',
    'ei', 'eieren', 'havermelk', 'sojamelk', 'amandelmelk', 'toetje', 'pudding'],
  'kaas-vleeswaren': ['kaas', 'jonge kaas', 'oude kaas', 'geitenkaas', 'mozzarella', 'parmezaan', 'feta', 'brie', 'camembert',
    'roomkaas', 'smeerkaas', 'ham', 'kipfilet', 'rookvlees', 'salami', 'cervelaat', 'leverworst', 'paté', 'pate', 'filet americain',
    'beleg', 'vleeswaren'],
  'vlees-vis': ['vlees', 'gehakt', 'kip', 'kipdij', 'kippenpoot', 'biefstuk', 'speklap', 'spek', 'spekjes', 'worst', 'rookworst',
    'braadworst', 'hamburger', 'karbonade', 'schnitzel', 'shoarma', 'saucijs', 'slavink', 'vis', 'zalm', 'tonijn', 'kabeljauw',
    'garnaal', 'mosselen', 'haring', 'makreel', 'vegaburger', 'tofu', 'tempeh'],
  'pasta-rijst-wereld': ['pasta', 'spaghetti', 'macaroni', 'penne', 'lasagne', 'tagliatelle', 'noedels', 'mie', 'rijst',
    'zilvervliesrijst', 'couscous', 'bulgur', 'quinoa', 'tomatenpuree', 'passata', 'pastasaus', 'pesto', 'ketjap', 'sojasaus',
    'currypasta', 'kokosmelk', 'taco', 'bloem', 'meel', 'suiker', 'bakpoeder', 'olie', 'olijfolie', 'azijn', 'mayonaise', 'mayo',
    'ketchup', 'mosterd', 'saus', 'bouillon', 'bouillonblokje', 'zout', 'peper', 'kruiden', 'soep', 'blik', 'bonen'],
  'ontbijt-beleg': ['hagelslag', 'pindakaas', 'jam', 'honing', 'appelstroop', 'chocopasta', 'nutella', 'muesli', 'cornflakes',
    'havermout', 'granola', 'ontbijtgranen', 'vlokken', 'muisjes', 'speculoos'],
  'snoep-snacks': ['chips', 'nootjes', 'noten', 'pinda', 'borrelnootjes', 'snoep', 'drop', 'chocolade', 'reep', 'koekje',
    'koekjes', 'stroopwafel', 'popcorn', 'snack', 'rijstwafel', 'ontbijtkoekje', 'kauwgom', 'zoutjes'],
  dranken: ['water', 'spa', 'bronwater', 'frisdrank', 'cola', 'sinas', 'limonade', 'ranja', 'sap', 'jus', 'jus d’orange',
    "jus d'orange", 'appelsap', 'sinaasappelsap', 'koffie', 'koffiebonen', 'koffiepads', 'thee', 'bier', 'wijn', 'rode wijn',
    'witte wijn', 'prosecco', 'ice tea', 'energiedrank', 'tonic'],
  diepvries: ['ijs', 'ijsjes', 'diepvriespizza', 'pizza', 'friet', 'patat', 'diepvriesgroente', 'spinazie à la crème',
    'vissticks', 'bitterballen', 'kroket', 'frikandel', 'loempia'],
  huishouden: ['wc-papier', 'wc papier', 'wcpapier', 'wc-rol', 'wc rol', 'wcrol', 'toiletpapier', 'toilet papier', 'toiletrol', 'keukenpapier', 'keukenrol', 'tissues', 'zakdoekjes', 'afwasmiddel', 'vaatwastablet',
    'vaatwastabletten', 'wasmiddel', 'wasverzachter', 'schoonmaakmiddel', 'allesreiniger', 'bleek', 'chloor', 'ontkalker',
    'vuilniszak', 'vuilniszakken', 'afvalzak', 'pedaalemmerzak', 'aluminiumfolie', 'folie', 'huishoudfolie', 'bakpapier',
    'boterhamzakje', 'diepvrieszak', 'spons', 'sponsje', 'theedoek', 'batterij', 'batterijen', 'lamp', 'lampje', 'kaars',
    'kaarsje', 'lucifer', 'aansteker'],
  verzorging: ['tandpasta', 'tandenborstel', 'flosdraad', 'mondwater', 'shampoo', 'conditioner', 'douchegel', 'zeep', 'handzeep',
    'deodorant', 'deo', 'scheermesje', 'scheerschuim', 'bodylotion', 'zonnebrand', 'zonnebrandcrème', 'crème', 'creme',
    'maandverband', 'tampon', 'tampons', 'inlegkruisje', 'wattenschijfje', 'wattenstaafje', 'pleister', 'pleisters',
    'paracetamol', 'ibuprofen', 'medicijn', 'vitamine', 'vitamines', 'lenzenvloeistof', 'make-up', 'nagellak'],
  'baby-kind': ['luier', 'luiers', 'billendoekje', 'billendoekjes', 'babydoekjes', 'flesvoeding', 'babyvoeding', 'potje', 'potjes',
    'speen', 'fopspeen', 'babyshampoo', 'zwemluier', 'zwemluiers', 'knijpfruit'],
  huisdier: ['kattenvoer', 'hondenvoer', 'kattenbakvulling', 'kattenbak', 'brokjes', 'hondensnack', 'vogelvoer', 'visvoer',
    'kauwbot', 'hondenzak', 'poepzakje'],
};

const zonderAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Apostrof weg (paprika's = paprikas), streepje = spatie (wc-papier = wc papier), "500gr" = "500 gr".
const schoon = (s: string) => zonderAccent(s.toLowerCase()).replace(/[’'`´]/g, '').replace(/[^a-z0-9]+/g, ' ')
  .replace(/\b(\d+)(x|st|stuks|gr|gram|g|kg|kilo|ml|cl|dl|l|ltr|liter|pak|pakken|zak|zakken|fles|flessen|rollen)\b/g, '$1 $2').trim();

/** Enkelvoud, meervoud en verkleinwoord van één woord (genoeg voor boodschappen; geen volledige grammatica). */
function vormen(w: string): string[] {
  const uit = new Set([w]);
  uit.add(w + 's'); uit.add(w + 'en'); uit.add(w + 'n');
  uit.add(w + 'je'); uit.add(w + 'tje'); uit.add(w + 'pje'); uit.add(w + 'jes'); uit.add(w + 'tjes'); uit.add(w + 'pjes');
  // Dubbele medeklinker: kers → kersen, bes → bessen; open klinker: banaan → bananen, peer → peren.
  if (/[^aeiou][aeiou][^aeiou]$/.test(w)) { uit.add(w + w.slice(-1) + 'en'); uit.add(w + w.slice(-1) + 'etje'); uit.add(w + w.slice(-1) + 'etjes'); }
  const lang = /([^aeiou])(aa|ee|oo|uu)([^aeiou])$/.exec(w);
  if (lang) { const kort = w.slice(0, -3) + lang[2][0] + lang[3]; uit.add(kort + 'en'); uit.add(w.slice(0, -2) + lang[3] + 'en'); }
  if (w.endsWith('f')) uit.add(w.slice(0, -1) + 'ven');
  if (w.endsWith('s')) uit.add(w.slice(0, -1) + 'zen');
  return [...uit];
}

// Afgeleide vormen die in het dagelijks taalgebruik iets anders betekenen ("een uitje" is geen kleine ui).
const GEEN_PRODUCT = new Set(['uitje', 'uitjes', 'vissen', 'spaen', 'spaatje', 'gistje', 'gistn', 'gisten', 'kammen', 'kamen', 'sluis', 'bolen', 'portje', 'porten', 'lammen', 'eens', 'een', 'ein', 'levers', 'leveren', 'rumen']);

type Tabel = Map<string, CategorieSleutel>;
/** Opzoektabel: eerst de termen precies zoals ze in de lijsten staan, daarna pas de afgeleide vormen, zodat "koekjes"
 *  (snacks) niet bij "koek" (bakkerij) belandt. Een eerdere lijst gaat voor op een latere. */
function maakTabel(lijsten: [CategorieSleutel, string[]][], metVormen = true): Tabel {
  const t: Tabel = new Map();
  for (const [sleutel, lijst] of lijsten) for (const term of lijst) { const k = schoon(term); if (k && !t.has(k)) t.set(k, sleutel);
    // "lay s" in de lijst is ook "lays" (zo blijft "Lay's" over zonder apostrof).
    const aaneen = k.replace(/ s$/, 's'); if (!t.has(aaneen)) t.set(aaneen, sleutel); }
  if (metVormen) for (const [sleutel, lijst] of lijsten) for (const term of lijst) {
    const delen = schoon(term).split(' ');
    const laatste = delen.pop()!;
    for (const v of vormen(laatste)) { const k = [...delen, v].join(' '); if (!t.has(k) && !GEEN_PRODUCT.has(k)) t.set(k, sleutel); }
  }
  return t;
}
const uitTekst = (o: object) => (Object.entries(o) as [CategorieSleutel, string][])
  .map(([k, s]): [CategorieSleutel, string[]] => [k, s.split(',').map(x => x.trim()).filter(Boolean)]);
const BASIS = Object.entries(WOORDEN) as [CategorieSleutel, string[]][];
const BASISTABEL = maakTabel(BASIS);
const TABEL = maakTabel([...BASIS, ...uitTekst(PRODUCTEN)]);
const MERKTABEL = maakTabel(uitTekst(MERKEN), false);
// Langste achterdeel eerst: "roomijs" vóór een korter deel, "pindakaas" vóór "kaas".
const DELEN = uitTekst(ACHTERDELEN).flatMap(([k, l]) => l.map((d): [string, CategorieSleutel] => [schoon(d), k])).sort((a, b) => b[0].length - a[0].length);
const LANGSTE = Math.max(...[...TABEL.keys(), ...MERKTABEL.keys()].map(k => k.split(' ').length));

// Woorden die niets over het product zeggen: aantallen, maten, verpakking en omschrijving.
const MATEN = new Set(('x st stuk stuks gr gram g kg kilo kilos ml cl dl l ltr liter liters pond ons half halve heel hele paar wat extra flink aantal '
  + 'pak pakje pakjes pakken zak zakje zakjes zakken fles flesje flesjes flessen doos doosje doosjes dozen tray trays krat kratje kratten bak bakje bakjes bakken blikje blikjes blikken '
  + 'pot potje potjes potten tube tubes bos bosje bosjes net netje netjes rol rolletje rollen plak plakje plakjes plakken tros trossen krop kroppen struik set multipack grootverpakking voordeelpak familiepak familieverpakking '
  + 'een twee drie vier vijf zes zeven acht negen tien twaalf').split(' '));
const OMSCHRIJVING = new Set(('de het wat nog iets lekker lekkere vers verse bio biologisch biologische gesneden geraspt geraspte gewoon gewone goedkoop goedkope huismerk groot grote klein kleine mini '
  + 'nieuw nieuwe naturel rijp rijpe vegan vegetarisch vegetarische glutenvrij glutenvrije lactosevrij lactosevrije suikervrij suikervrije light zero ah albert heijn jumbo lidl aldi plus dirk hema kruidvat etos '
  + 'aanbieding bonus graag misschien of ook mager magere houdbaar houdbare ongezouten gezouten los losse voor van met zonder in op uit bij en').split(' '));
const isMaat = (w: string) => /^\d/.test(w) || MATEN.has(w);
// Wat hierna komt, beschrijft het product ("kaas voor op de pizza", "yoghurt met aardbeien").
const BIJZIN = new Set(['voor', 'met', 'zonder', 'van', 'tegen', 'op', 'in', 'uit', 'bij', 'om', 'als']);

// Met een van deze woorden erbij is het geen product uit de winkel, ook al staat er een in ("peren boom snoeien").
const GEEN_BOODSCHAP = new Set('cadeau cadeautje cadeaubon kostuum verkleedkleren snoeien naaien mailen antenne reservering recept'.split(' '));

interface Treffer { k: CategorieSleutel; i: number; n: number }

// Smaken: staat er ook een ander product, dan telt dat ("noodles kip", "ijs chocolade"), net als bij groente en fruit.
const SMAAK = new Set('kip rund vis zalm tonijn kaas ham spek bacon chocolade noten honing karamel caramel hazelnoot amandel munt creme pinda pindakaas speculoos zout peper curry'.split(' '));

/** De langste term wint; bij gelijke lengte het laatste woord ("volle melk", "zak chips"). Is dat een smaak (groente of
 *  fruit) en staat er ook een ander product, dan telt dat product: "yoghurt aardbei", "chips paprika". */
function zoek(woorden: string[], tabel: Tabel): Treffer | null {
  for (let n = Math.min(LANGSTE, woorden.length); n >= 1; n--) {
    let smaak: Treffer | null = null;
    for (let i = woorden.length - n; i >= 0; i--) {
      const k = tabel.get(woorden.slice(i, i + n).join(' '));
      if (!k) continue;
      if (n > 1 || (k !== 'groente-fruit' && !SMAAK.has(woorden[i]))) return { k, i, n };
      smaak ??= { k, i, n };
    }
    if (smaak) return smaak;
  }
  return null;
}

/** Een samenstelling die op een bekend product eindigt ("bosvruchtenyoghurt"). */
function samenstelling(w: string): CategorieSleutel | null {
  if (w.length < 6 || GEEN_SAMENSTELLING.has(w)) return null;
  const deel = DELEN.find(([d]) => w.endsWith(d) && w.length - d.length >= 3);
  return deel && !/boterham(?:men|metje|metjes)?$/.test(w) ? deel[1] : null;
}
function zoekSamenstelling(woorden: string[]): CategorieSleutel | null {
  for (let i = woorden.length - 1; i >= 0; i--) { const k = samenstelling(woorden[i]); if (k) return k; }
  return null;
}

/** Precies één vergissing: een letter te veel, te weinig, verkeerd of verwisseld. */
function scheeltEen(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const ra = a.slice(i), rb = b.slice(i);
  return ra.slice(1) === rb || ra === rb.slice(1) || ra.slice(1) === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}
// Hoe een woord klinkt: dubbele letters enkel en ch als g ("brocolli" = "broccoli", "hagelslach" = "hagelslag").
const klank = (w: string) => w.replace(/ch/g, 'g').replace(/([a-z])\1/g, '$1');
let klanken: Map<string, [string, string, CategorieSleutel][]> | null = null;   // op eerste letter
/** Een typefout in een langer woord, alleen als alle producten die erop lijken in dezelfde categorie staan. */
function typefout(w: string): CategorieSleutel | null {
  if (w.length < 5 || GEEN_TYPFOUT.has(w) || GEEN_SAMENSTELLING.has(w) || /kaart(?:en|je|jes)?$/.test(w)) return null;
  if (!klanken) {
    klanken = new Map();
    for (const [t, k] of TABEL) if (!t.includes(' ') && t.length > 4) klanken.set(t[0], [...(klanken.get(t[0]) ?? []), [t, klank(t), k]]);
  }
  const kw = klank(w);
  let uit: CategorieSleutel | null = null;
  for (const [term, kt, k] of klanken.get(w[0]) ?? []) {
    if (Math.abs(term.length - w.length) > 3) continue;
    // Bij een kort woord alleen een vergeten of extra letter ("koffe"), geen andere letter: dat is al gauw een ander woord.
    const lijkt = w.length < 6 ? w.length !== term.length && scheeltEen(w, term) : kw === kt || scheeltEen(w, term) || scheeltEen(kw, kt);
    if (!lijkt) continue;
    if (uit && uit !== k) return null;
    uit = k;
  }
  return uit;
}

function bepaal(naam: string): CategorieSleutel {
  const woorden = schoon(naam).split(' ').filter(Boolean);
  if (woorden.some(w => GEEN_BOODSCHAP.has(w))) return 'overig';
  const diepvries = woorden.some(w => w === 'diepvries' || w === 'bevroren');
  const proef = (ws: string[]): CategorieSleutel | null => {
    // "Potje augurken": de verpakking telt alleen mee als er verder niets staat.
    const zonderMaat = ws.filter(w => !isMaat(w));
    const t = zoek(ws, TABEL);
    const kern = t && zonderMaat.length && t.n === 1 && isMaat(ws[t.i]) ? zoek(zonderMaat, TABEL) : t;
    // Een merk van meer woorden ("Ben & Jerry's", "Coca Cola") zegt meer dan één los woord.
    const merk = zoek(ws, MERKTABEL);
    // "Felix vis" is kattenvoer en "Olvarit worteltjes" babyvoeding: bij die merken is het product alleen de smaak.
    const voerOfBaby = merk && kern && (merk.k === 'huisdier' || merk.k === 'baby-kind') && (kern.k === 'groente-fruit' || SMAAK.has(ws[kern.i]));
    if (kern && !voerOfBaby && !(merk && merk.n > kern.n)) return kern.k;
    return merk?.k ?? zoekSamenstelling(zonderMaat);
  };
  const knip = woorden.findIndex((w, i) => i > 0 && BIJZIN.has(w));
  // Een vaste uitdrukking over de knip heen ("tonijn in blik", "tomaten in blik") gaat voor.
  const geheel = zoek(woorden, TABEL);
  const k = (geheel && geheel.n > 1 && knip >= geheel.i && knip < geheel.i + geheel.n ? geheel.k : null)
    ?? (knip > 0 ? proef(woorden.slice(0, knip)) : null) ?? proef(woorden) ?? proef(woorden.filter(w => !OMSCHRIJVING.has(w)));
  const metVries = (c: CategorieSleutel): CategorieSleutel => diepvries && c !== 'huishouden' ? 'diepvries' : c;
  if (k) return metVries(k);
  const rest = woorden.filter(w => !isMaat(w) && !OMSCHRIJVING.has(w));
  if (rest.length && rest.length <= 2) for (let i = rest.length - 1; i >= 0; i--) { const f = typefout(rest[i]); if (f) return metVries(f); }
  return diepvries ? 'diepvries' : 'overig';
}

// Het scherm vraagt dezelfde namen steeds opnieuw; een kleine, begrensde voorraad houdt dat snel.
const BEKEND = new Map<string, CategorieSleutel>();

/**
 * De categorie van een boodschap, zonder netwerk. Alleen hele woorden en duidelijke samenstellingen: "hamer" is geen ham,
 * "visite" geen vis. Volgorde: product, merk, samenstelling, typefout; wat dan nog onbekend is, is Overig.
 */
export function categorie(naam: string): CategorieSleutel {
  let k = BEKEND.get(naam);
  if (!k) { k = bepaal(naam); if (BEKEND.size >= 2000) BEKEND.clear(); BEKEND.set(naam, k); }
  return k;
}

// Producten die los getypt net zo goed iets anders zijn ("Kapper" is een afspraak of taak, geen kappertje).
const OOK_IETS_ANDERS = new Set(('kapper kappers port lam eend eenden konijn konijnen ontbijt dessert drinken beslag hagel raap kluif emmer emmers dweil zeem bezem kam verband fris cups hooi stro '
  + 'thermometer medicijnen zelftest serum lever slab spijs banket soesje bol bollen schol paling biest snacks wafel krat thee water lam aroma toast tape liga spies magnesium gaasje '
  + 'knak steak bief maat vetbol zaagsel stoffer tissue pitten').split(' '));

/**
 * Noemt deze tekst een boodschap (voor de centrale +, zin.ts)? Strenger dan categorie(): de beginlijst zoals altijd, en een
 * nieuw woord alleen als er verder niets staat dan een aantal of omschrijving ("2 pakken hummus" wel, "hummus maken" niet).
 */
export function isProduct(naam: string): boolean {
  const woorden = schoon(naam).split(' ').filter(Boolean);
  if (zoek(woorden, BASISTABEL)) return true;
  // "Brownies bakken" is een taak; "brownies 2 bakken" een hoeveelheid.
  if (woorden.length > 1 && /^(?:bakken|pakken|plakken|rollen)$/.test(woorden.at(-1)!) && !isMaat(woorden.at(-2)!)) return false;
  const rest = woorden.filter(w => !isMaat(w) && !OMSCHRIJVING.has(w));
  const kern = rest.join(' ');
  return rest.length > 0 && TABEL.has(kern) && !OOK_IETS_ANDERS.has(kern);
}

/**
 * De volgorde van de categorieën op het scherm. Eén plek, zodat een latere looproute per winkel (K12) alleen hier iets
 * verandert; het scherm zet de volgorde nergens zelf vast.
 */
export function categorieVolgorde(): Categorie[] {
  return CATEGORIEEN;
}

/** Groepen voor het scherm, in de volgorde van categorieVolgorde(); alleen categorieën waar iets in staat. */
export function perCategorie<T extends { naam: string }>(items: T[]): { categorie: Categorie; items: T[] }[] {
  const groepen = new Map<CategorieSleutel, T[]>();
  for (const it of items) { const k = categorie(it.naam); groepen.set(k, [...(groepen.get(k) ?? []), it]); }
  return categorieVolgorde().filter(c => groepen.has(c.sleutel)).map(c => ({ categorie: c, items: groepen.get(c.sleutel)! }));
}

export const categorieNaam = (s: CategorieSleutel) => CATEGORIEEN.find(c => c.sleutel === s)?.naam ?? 'Overig';
