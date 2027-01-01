// Pushmeldingen fase 1, spoor 1b: geclaimde meldingen naar de pushdiensten sturen (docs/thuisplanner-pushmeldingen-
// ontwerp.md §3.8, contract §4–§6). Alleen de database roept deze functie aan: private.meldingen_ronde() (pg_cron, elke
// minuut), en alleen als er geclaimde meldingen zijn, via pg_net met het wachtrijgeheim uit Vault. Zonder het juiste
// geheim (in constante tijd vergeleken): 401 en er gebeurt niets. Er is geen route voor gebruikers of de app.
//
// De functie antwoordt meteen (202) en werkt op de achtergrond verder (EdgeRuntime.waitUntil), zoals stuur-uitnodiging.
// Claims, termijnen, teruggeven en herhalen: _gedeeld/meldingronde.ts. Versleuteling (aes128gcm), VAPID en de lijst met
// toegelaten endpoints: _gedeeld/webpush.ts.
//
// Geheimen (per omgeving een eigen akkoord; lokaal alleen een testpaar): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
// VAPID_SUBJECT, en het wachtrijgeheim (WACHTRIJ_GEHEIM). Logregels bevatten alleen codes en aantallen: nooit een titel,
// tekst, endpoint, sleutel of item-id.
import { geheimGelijk, instelling, json, log, rpc } from '../_gedeeld/k1.ts';
import { foutCodes, meldingronde } from '../_gedeeld/meldingronde.ts';
import { maakVerstuur, PushFout, testdienstBasis, VapidBuffer, vapidSleutels } from '../_gedeeld/webpush.ts';

// Het VAPID-token per pushdienst-origin hergebruiken (12 uur), zolang deze instantie van de functie leeft.
let buffer: VapidBuffer | null = null;
let bufferSleutel = '';

async function vapid(): Promise<VapidBuffer> {
  const publiek = instelling('VAPID_PUBLIC_KEY'), privaat = instelling('VAPID_PRIVATE_KEY'), onderwerp = instelling('VAPID_SUBJECT');
  const sleutel = `${publiek}|${privaat}|${onderwerp}`;          // alleen in het geheugen, nooit in een log
  if (!buffer || bufferSleutel !== sleutel) {
    buffer = new VapidBuffer(await vapidSleutels(publiek, privaat, onderwerp));
    bufferSleutel = sleutel;
  }
  return buffer;
}

async function verwerk(): Promise<void> {
  const logR = (g: Record<string, string | number | boolean | null>) => log('stuur-meldingen', g);
  let v: VapidBuffer;
  // Zonder (geldige) VAPID-sleutels niets pakken: de meldingen blijven bij de database en vervallen daar (§6.2).
  try { v = await vapid(); }
  catch (e) { logR({ uitkomst: 'geen vapid', code: e instanceof PushFout ? e.code : 'ONTBREEKT' }); return; }
  const testBasis = testdienstBasis(Deno.env.get('PUSH_TESTDIENST_URL'), Deno.env.get('SUPABASE_URL'));
  const telling = await meldingronde({
    rpc, log: logR, nieuweId: () => crypto.randomUUID(),
    verstuur: maakVerstuur({ vapid: v, testBasis }),
  });
  logR({ ...telling, tokens: v.aangemaakt, testdienst: testBasis !== null });
}

Deno.serve(async req => {
  if (req.method !== 'POST') return json(405, {});
  const geheim = req.headers.get('x-thuisplanner-wachtrij') ?? '';
  let verwacht: string;
  try { verwacht = instelling('WACHTRIJ_GEHEIM'); } catch { return json(503, {}); }
  if (verwacht.length < 32 || !geheimGelijk(geheim, verwacht)) return json(401, {});
  // Bij een storing: alleen welke stap en welke status (codes), nooit een foutbericht met mogelijk een adres of inhoud.
  const werk = verwerk().catch(e => log('stuur-meldingen', { uitkomst: 'storing', ...foutCodes(e) }));
  const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
  if (rt?.waitUntil) { rt.waitUntil(werk); return json(202, {}); }
  await werk;
  return json(200, {});
});
