// Thuisplanner · Mijn spullen & Documenten: bestanden bewaren en openen (docs/thuisplanner-spullen-documenten.md §6.3
// en §14). Framework-onafhankelijk, zoals de sync: werkt in de browser en in node (de integratietests).
//
// Uploaden in twee fasen, met dezelfde regels als de rest van de sync:
//  1. de rij op 'wacht' via de sync (vaste UUID van de app; de server zet de status, de client kan dat niet);
//     Bestond de rij al (een eerdere poging met dezelfde UUID), dan krijgt hij eerst de gegevens van déze poging, via
//     de gewone bijwerkroute met versiecontrole (zichtbaarheid, titel; ook bij een nieuw spul). Zie afstemmen().
//  2. het bestand naar <household_id>/<document_id>/origineel in de privé-bucket "documenten" (nooit overschrijven;
//     de policy staat alleen een eigen 'wacht'-document toe);
//  3. de Edge Function bevestig-upload: magic bytes, grootte en type op de server, dan pas 'klaar';
//  4. daarna de koppelingen met spullen.
// Mislukt een stap, dan zegt het resultaat welke (fase) en of opnieuw proberen zin heeft. Er wordt niets "bewaard"
// genoemd vóór stap 3. Een 'wacht'-document dat blijft hangen, ruimt de opruimronde na 24 uur op.
//
// Openen: een ondertekende link van 60 seconden, als bijlage, en het bestand met cache: 'no-store' opgehaald. Zo komt
// een factuur niet in de browsercache; de app maakt er een blob-adres van in het geheugen.

export const BUCKET = 'documenten';
export const LINK_SECONDEN = 60;

/** Het vaste pad van een document (zoals storage_path in de database). */
export const padVan = (huishoudenId, documentId) => `${huishoudenId}/${documentId}/origineel`;

const geenVerbinding = () => globalThis.navigator?.onLine === false;
const MELDING = {
  offline: 'Geen verbinding: het document is niet bewaard. Probeer het opnieuw als je weer verbinding hebt.',
  upload: 'Het bestand kon niet worden verstuurd. Probeer het opnieuw; er komt geen tweede document bij.',
  controle: 'Dit bestand is geweigerd: het is geen PDF of foto, of het klopt niet met wat er werd verstuurd.',
  bevestigen: 'Het is nog niet bevestigd dat het bestand goed is aangekomen. Probeer het opnieuw.',
  openen: 'Het bestand kon niet worden geopend. Probeer het opnieuw.',
  fout: 'Er ging iets mis. Probeer het opnieuw.',
  anders: 'Dit document of spul is intussen verwijderd of met een ander bestand bewaard. Begin opnieuw; er is niets geüpload.',
  conflict: 'Iemand anders heeft dit net aangepast. Je invoer staat er nog: kijk hem na en bewaar opnieuw, dan gaan jouw waarden voor.',
};

// Velden die na toevoegen vastliggen (de database weigert een wijziging, guard_spul_of_document).
const VAST = { documents: ['owner_member_id', 'mime', 'size_bytes', 'sha256'], possessions: ['owner_member_id'] };
// Vergelijken zoals de database het teruggeeft: undefined = null, objecten (jsonb) zonder volgorde van sleutels.
const norm = v => (v === undefined || v === null ? null
  : Array.isArray(v) ? v.map(norm)
  : typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, norm(v[k])]))
  : v);
const gelijk = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/**
 * @param {object} o
 * @param {import('@supabase/supabase-js').SupabaseClient} o.supabase  client met de sessie van de gebruiker (nooit service-role)
 * @param {{ acties: object, vernieuw: () => Promise<void> }} o.sync  de sync van hetzelfde huishouden, met spullen: true
 * @param {string} o.huishoudenId
 * @param {() => string} o.nieuweId  UUID's van de app (zoals de sync)
 */
export function maakSpullenOpslag({ supabase, sync, huishoudenId, nieuweId }) {
  /** Fase 2 en 3: uploaden en laten controleren. Ook bij opnieuw proberen (dezelfde document-UUID). */
  async function uploadEnBevestig(documentId, bytes, mime) {
    const pad = padVan(huishoudenId, documentId);
    if (geenVerbinding()) return { ok: false, fase: 'offline', opnieuw: true, tekst: MELDING.offline };
    let up;
    try {
      up = await supabase.storage.from(BUCKET).upload(pad, bytes, { contentType: mime, upsert: false, cacheControl: '0' });
    } catch {
      up = { error: { onzeker: true } };
    }
    // Er staat al een object (een eerdere poging kwam aan): niet overschrijven, maar wel laten controleren.
    const alEr = up.error && (String(up.error.statusCode) === '409' || /exist|duplicate/i.test(up.error.message || ''));
    if (up.error && !alEr) {
      // Een eerdere poging is misschien al helemaal gelukt (het antwoord van bevestig-upload ging verloren): dan staat het
      // document op 'klaar' en weigert de opslag terecht een nieuwe upload. Dan is dit geen fout (P2, review PR #54).
      let st = null;
      try { st = (await supabase.from('documents').select('upload_status').eq('id', documentId).maybeSingle()).data?.upload_status ?? null; } catch { st = null; }
      if (st === 'klaar') return { ok: true };
      // Al geweigerd door de server (het antwoord op bevestigen ging eerder verloren): opnieuw proberen heeft geen zin.
      if (st === 'mislukt') return { ok: false, fase: 'controle', opnieuw: false, tekst: MELDING.controle };
      return { ok: false, fase: 'upload', opnieuw: true, tekst: MELDING.upload };
    }
    let r;
    try {
      r = await supabase.functions.invoke('bevestig-upload', { body: { document_id: documentId } });
    } catch {
      return { ok: false, fase: 'bevestigen', opnieuw: true, tekst: MELDING.bevestigen };
    }
    if (!r.error && r.data?.status === 'klaar') return { ok: true };
    const status = r.error?.context?.status;
    let body = null;
    try { body = r.error?.context ? await r.error.context.json() : null; } catch { body = null; }
    if (status === 409 && body?.status === 'klaar') return { ok: true };          // al eerder bevestigd
    if (status === 422 || (status === 409 && body?.status === 'mislukt')) return { ok: false, fase: 'controle', opnieuw: false, tekst: MELDING.controle };
    return { ok: false, fase: 'bevestigen', opnieuw: true, tekst: MELDING.bevestigen };
  }

  /**
   * Na toevoegen met een vaste UUID (ook als de rij er al was van een eerdere poging, 23505): de rij moet de waarden van
   * déze poging hebben, vóór er iets wordt geüpload of gekoppeld (P1, tweede review PR #54). Koos de gebruiker na een
   * mislukte poging bijvoorbeeld "Alleen ik", dan gaat die keuze via de gewone, geautoriseerde bijwerkroute met de
   * versie van de rij zoals die nu is (een gelijktijdige wijziging geeft een conflict, geen stille overschrijving).
   * Een rij die weg is, of met een ander bestand of een andere eigenaar, is een andere invoer: dan gaat het niet verder.
   */
  async function afstemmen(tabel, id, velden, bijwerken, verwacht, eigen = []) {
    const gewenst = Object.fromEntries(Object.entries(velden).filter(([, v]) => v !== undefined));
    const kolommen = [...new Set(['id', 'version', 'deleted_at', ...Object.keys(gewenst)])].join(',');
    let r;
    try { r = await supabase.from(tabel).select(kolommen).eq('id', id).eq('household_id', huishoudenId).maybeSingle(); }
    catch { return { ok: false, opnieuw: true, tekst: MELDING.fout }; }
    if (r.error) return { ok: false, opnieuw: true, tekst: MELDING.fout };
    const rij = r.data;
    if (!rij || rij.deleted_at || VAST[tabel].some(k => k in gewenst && !gelijk(rij[k], gewenst[k]))) {
      return { ok: false, opnieuw: false, tekst: MELDING.anders };
    }
    const anders = Object.fromEntries(Object.entries(gewenst).filter(([k, v]) => !VAST[tabel].includes(k) && !gelijk(rij[k], v)));
    if (!Object.keys(anders).length) return { ok: true };
    // Geen stille overschrijving van iemand anders (review PR #54, R1). De rij telt alleen als "van ons" als de
    // veranderbare velden gelijk zijn aan wat deze invoer eerder zelf instuurde (`eigen`); anders paste iemand anders
    // hem aan: conflict. Bewust op inhoud en niet op een versie die de app ergens "kende": die toestand werkt Realtime
    // ook bij (dan zou de versie van de partner als bekend gelden), en de server hoogt de versie zelf op (bevestig-upload
    // bij 'klaar'). Alleen na een getoonde conflictmelding stuurt de app de versie van die melding mee (`verwacht`):
    // dan zet de gebruiker bewust door, en een nieuwe wijziging sindsdien geeft opnieuw een conflict. Het bijwerken zelf
    // gebeurt altijd met een versie, dus ook een wijziging tussen lezen en schrijven geeft een conflict.
    let versie = verwacht;
    if (versie == null) {
      const veranderlijk = Object.keys(gewenst).filter(k => !VAST[tabel].includes(k));
      const vanOns = !eigen.length || eigen.some(e => veranderlijk.every(k => gelijk(rij[k], e[k])));
      if (!vanOns) return { ok: false, opnieuw: true, conflict: true, versie: rij.version, tekst: MELDING.conflict };
      versie = rij.version;
    }
    const b = await bijwerken(rij, anders, versie);
    if (b.ok) return { ok: true };
    return b.melding?.soort === 'conflict'
      ? { ok: false, opnieuw: true, conflict: true, versie: rij.version, tekst: MELDING.conflict }
      : { ok: false, opnieuw: true, tekst: b.melding?.tekst ?? MELDING.fout };
  }

  return {
    padVan: id => padVan(huishoudenId, id),

    /**
     * Een document bewaren, eventueel met een nieuw spul en koppelingen.
     * Bij opnieuw proberen: `documentEigen` / `nieuwSpul.eigen` zijn de velden die deze invoer eerder instuurde (een rij
     * met andere waarden paste iemand anders aan: conflict). `documentVersie` / `nieuwSpul.versie` alleen na een getoonde
     * conflictmelding: de versie van die melding, om bewust door te zetten;
     * is de rij sindsdien door iemand anders aangepast, dan volgt een conflict (met `versie`: de versie van nu).
     * @param {{ documentId: string, documentVersie?: number, documentEigen?: object[], velden: object, bytes: Blob | Uint8Array, spullen?: string[],
     *   nieuwSpul?: { id: string, velden: object, versie?: number, eigen?: object[] } | null }} n
     */
    async bewaarDocument({ documentId, documentVersie, documentEigen = [], velden, bytes, spullen = [], nieuwSpul = null }) {
      if (geenVerbinding()) return { ok: false, fase: 'offline', opnieuw: true, tekst: MELDING.offline };
      if (nieuwSpul) {
        const s = await sync.acties.spulToevoegen(nieuwSpul.id, nieuwSpul.velden);
        // Bij elke fout eerst ophalen: zo kent de app daarna de echte versies (ook van een rij waarvan het antwoord
        // verloren ging), en geeft de volgende poging geen vals conflict.
        // Intussen verwijderd: het afstemmen hieronder meldt dat (opnieuw: false, dan begint de app met een nieuw spul).
        if (!s.ok && !s.verwijderd) { await sync.vernieuw(); return { ok: false, fase: 'spul', opnieuw: true, tekst: s.melding?.tekst ?? MELDING.fout }; }
        const sa = await afstemmen('possessions', nieuwSpul.id, nieuwSpul.velden, sync.acties.spulBijwerken, nieuwSpul.versie, nieuwSpul.eigen ?? []);
        if (!sa.ok) { await sync.vernieuw(); return { fase: 'spul', ...sa }; }
      }
      const b = await sync.acties.documentBegin(documentId, velden);
      if (!b.ok) { await sync.vernieuw(); return { ok: false, fase: 'begin', opnieuw: true, tekst: b.melding?.tekst ?? MELDING.fout }; }
      const da = await afstemmen('documents', documentId, velden, sync.acties.documentBijwerken, documentVersie, documentEigen);
      if (!da.ok) { await sync.vernieuw(); return { fase: 'begin', ...da }; }
      const u = await uploadEnBevestig(documentId, bytes, velden.mime);
      if (!u.ok) { await sync.vernieuw(); return u; }
      for (const spulId of [...spullen, ...(nieuwSpul ? [nieuwSpul.id] : [])]) {
        const k = await sync.acties.documentKoppelen(documentId, spulId, nieuweId());
        if (!k.ok) { await sync.vernieuw(); return { ok: false, fase: 'koppelen', opnieuw: true, tekst: k.melding?.tekst ?? MELDING.fout, bewaard: true }; }
      }
      await sync.vernieuw();
      return { ok: true, documentId, spulId: nieuwSpul?.id };
    },

    /**
     * Een onvoltooid document van een eerdere poging opruimen voordat de app vers begint (ander of geweigerd bestand):
     * in één bijwerking persoonlijk én naar de prullenbak, zodat de partner de oude titel niet meer ziet (review PR #54,
     * P2-4). Op de server opgezocht, ook als de app de rij nooit terugzag. Een bewaard ('klaar') document, een rij die er
     * niet is en een rij die al persoonlijk in de prullenbak ligt, blijven zoals ze zijn.
     */
    async ruimOnvoltooidOp(documentId) {
      let r;
      try {
        r = await supabase.from('documents').select('id,version,upload_status,deleted_at,visibility,title,kind,document_date')
          .eq('id', documentId).eq('household_id', huishoudenId).maybeSingle();
      } catch { return { ok: false, tekst: MELDING.fout }; }
      if (r.error) return { ok: false, tekst: MELDING.fout };
      const rij = r.data;
      if (!rij || rij.upload_status === 'klaar' || (rij.deleted_at && rij.visibility === 'private')) return { ok: true };
      const b = await sync.acties.documentBijwerken(rij, { visibility: 'private', deleted_at: rij.deleted_at ?? new Date().toISOString() }, rij.version);
      return b.ok ? { ok: true } : { ok: false, tekst: b.melding?.tekst ?? MELDING.fout };
    },

    /** Opnieuw proberen na een mislukte upload of bevestiging: dezelfde UUID, nooit een tweede document. */
    opnieuwUploaden(documentId, bytes, mime) {
      return uploadEnBevestig(documentId, bytes, mime).finally(() => sync.vernieuw());
    },

    /**
     * Het bestand ophalen om buiten de app te openen: een ondertekende link (60 s, als bijlage) en no-store, zodat het
     * niet in de browsercache komt. Geeft een Blob, of null met een vaste melding.
     */
    async openBestand(documentId) {
      if (geenVerbinding()) return { ok: false, tekst: MELDING.offline };
      const l = await supabase.storage.from(BUCKET).createSignedUrl(padVan(huishoudenId, documentId), LINK_SECONDEN, { download: true });
      if (l.error || !l.data?.signedUrl) return { ok: false, tekst: MELDING.openen };
      try {
        const r = await fetch(l.data.signedUrl, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) return { ok: false, tekst: MELDING.openen };
        return { ok: true, blob: await r.blob() };
      } catch {
        return { ok: false, tekst: MELDING.openen };
      }
    },
  };
}
