// Bijwerken zonder nieuw beginschermicoon (lib/versie.ts, components/NieuweVersie.tsx).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NieuweVersie } from '../src/components/NieuweVersie';
import { getelderFetch } from '../src/lib/onderweg';
import { ietsBezig, versieOpServer, versieUitHtml, WEG_MS } from '../src/lib/versie';

const html = (js: string, css = 'index-stijl.css') => `<!doctype html><script type="module" crossorigin src="./assets/${js}"></script><link rel="stylesheet" crossorigin href="./assets/${css}">`;
const OUD = html('index-oud.js'), NIEUW = html('index-nieuw.js');

describe('welke versie', () => {
  it('volgt uit de bestandsnamen, ook als alleen de opmaak wijzigt; een andere pagina telt nooit', () => {
    expect(versieUitHtml(OUD)).toBe('index-oud.js index-stijl.css');
    expect(versieUitHtml(html('index-oud.js', 'index-x.css'))).not.toBe(versieUitHtml(OUD));
    expect(versieUitHtml('<html><script src="/cdn-cgi/access/login.js"></script></html>')).toBeNull();
  });
  it('geen verbinding of een storing: onbekend', async () => {
    expect(await versieOpServer(async () => { throw new TypeError('offline'); })).toBeNull();
    expect(await versieOpServer(async () => new Response(NIEUW, { status: 503 }))).toBeNull();
  });
});

describe('bijwerken', () => {
  let server = OUD, zicht: DocumentVisibilityState = 'visible';
  const herlaad = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T10:00:00'));
    sessionStorage.clear(); herlaad.mockClear(); server = OUD; zicht = 'visible';
    document.head.innerHTML = '<script type="module" src="./assets/index-oud.js"></script><link rel="stylesheet" href="./assets/index-stijl.css">';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => zicht);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(server)));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.head.innerHTML = ''; });
  const even = () => act(async () => { await vi.advanceTimersByTimeAsync(100); });
  const toon = async (openstaand = false, extra?: React.ReactNode) => { render(<><NieuweVersie aan herlaad={herlaad} openstaand={() => openstaand} />{extra}</>); await even(); };
  const wegEnTerug = async (ms = WEG_MS) => {
    zicht = 'hidden'; fireEvent(document, new Event('visibilitychange'));
    await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    zicht = 'visible'; fireEvent(document, new Event('visibilitychange'));
  };

  it('dezelfde versie: niets', async () => {
    await toon(); await wegEnTerug(); await even();
    expect(herlaad).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('terug in de app met een nieuwe versie: herlaadt zelf, en niet nog eens vlak daarna (geen lus)', async () => {
    await toon(); server = NIEUW;
    await wegEnTerug(); await even();
    expect(herlaad).toHaveBeenCalledTimes(1);
    await wegEnTerug(); await even();
    expect(herlaad).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Bijwerken' })).toBeVisible();
  });
  it('bij het openen met een oude pagina: herlaadt meteen', async () => {
    server = NIEUW; await toon();
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
  it('kort weg, of al begonnen: niet vanzelf, wel de knop', async () => {
    await toon(); server = NIEUW;
    await wegEnTerug(5_000); await even();
    expect(herlaad).not.toHaveBeenCalled();
    await wegEnTerug(); fireEvent.pointerDown(document.body); await even();
    expect(herlaad).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' })); await even();
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
  it('getypte tekst: niet vanzelf, en de knop waarschuwt eerst', async () => {
    await toon(false, <input aria-label="Product" defaultValue="melk" />); server = NIEUW;
    await wegEnTerug(); await even();
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' })); await even();
    expect(herlaad).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Nog niet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' })); await even();
    fireEvent.click(screen.getByRole('button', { name: 'Toch bijwerken' }));
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
  it('een opdracht die nog niet bevestigd is: niet vanzelf', async () => {
    await toon(true); server = NIEUW;
    await wegEnTerug(); await even();
    expect(herlaad).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Bijwerken' })).toBeVisible();
  });
  it('een wijziging die onderweg is: wacht erop en herlaadt pas daarna', async () => {
    await toon(); server = NIEUW;
    await wegEnTerug(5_000); await even();
    let klaar!: (r: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(r => { klaar = r; }));
    const afvinken = getelderFetch('https://x/rest/v1/shopping_items?id=eq.1', { method: 'PATCH' });
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' })); await even();
    expect(herlaad).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Even opslaan…' })).toBeDisabled();
    klaar(new Response('[]')); await afvinken; await even();
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
  it('blijft een wijziging hangen: waarschuwt in plaats van te herladen; alleen lezen telt niet', async () => {
    await toon(); server = NIEUW;
    await wegEnTerug(5_000); await even();
    let klaar!: (r: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(r => { klaar = r; }));
    const wijzigen = getelderFetch('https://x/rest/v1/rpc/set_packed', { method: 'POST' });
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(10_500); });
    expect(herlaad).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('nog onderweg');
    klaar(new Response('[]')); await wijzigen;
    fireEvent.click(screen.getByRole('button', { name: 'Nog niet' }));
    vi.mocked(fetch).mockImplementationOnce(() => new Promise<Response>(r => { klaar = r; }));
    const lezen = getelderFetch('https://x/rest/v1/rpc/my_memberships', { method: 'POST' });
    fireEvent.click(screen.getByRole('button', { name: 'Bijwerken' })); await even();
    expect(herlaad).toHaveBeenCalledTimes(1);
    klaar(new Response('[]')); await lezen;
  });
  it('browser blokkeert opslag helemaal: geen fout, wel de knop', async () => {
    await toon(); server = NIEUW;
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => { throw new DOMException('dicht', 'SecurityError'); });
    await wegEnTerug(); await even();
    expect(herlaad).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Bijwerken' })).toBeVisible();
  });
  it('geen opslag om een lus te voorkomen: niet vanzelf', async () => {
    await toon(); server = NIEUW;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('vol'); });
    await wegEnTerug(); await even();
    expect(herlaad).not.toHaveBeenCalled();
  });
  it('nog geen verbinding bij terugkeren: probeert het nog één keer', async () => {
    await toon(); server = NIEUW;
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('offline'));
    await wegEnTerug(); await even();
    expect(herlaad).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(4_100); });
    expect(herlaad).toHaveBeenCalledTimes(1);
  });
});

it('wat bezig is: een venster, een lopende opslag, invoer die niet is opgeslagen, ongedaan maken', () => {
  const doc = (b: string) => new DOMParser().parseFromString(b, 'text/html');
  for (const b of ['<div role="dialog"></div>', '<fieldset aria-busy="true"></fieldset>', '<div class="niet-opgeslagen"></div>', '<div class="melding"></div>', '<textarea>x</textarea>']) expect(ietsBezig(doc(b))).toBe(true);
  expect(ietsBezig(doc('<input><input type="date" value="2027-01-01"><input type="checkbox">'))).toBe(false);
});
