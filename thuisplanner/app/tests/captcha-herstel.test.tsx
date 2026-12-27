// Turnstile-herstel (19 december 2026). Aanleiding: op de bèta liep de onzichtbare controle vast ("Turnstile Widget seem
// to have hung", fout 300030). De gebruiker zag alleen "Bevestig eerst dat je geen robot bent", zonder uitleg. Nu:
// - een herhaalbare fout, een time-out of geen antwoord binnen WACHT_MS: eerst stil herstarten (reset), hoogstens
//   AUTO_POGINGEN keer, daarna een zichtbare widget met een melding die zegt wat je kunt doen, en de foutcode;
// - een fout in de instelling of een niet-ondersteunde browser: direct de melding, zonder herhalen;
// - "Opnieuw controleren" geeft altijd een nieuwe, zichtbare widget. De controle blijft verplicht.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AUTO_POGINGEN, Captcha, MELDING, soortVan, WACHT_MS } from '../src/components/Captcha';

interface Widget { id: string; opties: Record<string, (...a: unknown[]) => unknown> & { appearance?: string; retry?: string }; weg: boolean; resets: number }
let widgets: Widget[] = [];
beforeEach(() => {
  widgets = [];
  window.turnstile = {
    render: (_el: HTMLElement, opties: Record<string, unknown>) => {
      const w = { id: 'w' + (widgets.length + 1), opties: opties as Widget['opties'], weg: false, resets: 0 };
      widgets.push(w);
      return w.id;
    },
    remove: (id: string) => { const w = widgets.find(x => x.id === id); if (w) w.weg = true; },
    reset: (id: string) => { const w = widgets.find(x => x.id === id); if (w) w.resets += 1; },
  };
});
afterEach(() => { delete window.turnstile; vi.useRealTimers(); });

const actief = () => widgets.filter(w => !w.weg);
const laatste = () => actief().at(-1)!;
const knop = () => screen.queryByRole('button', { name: 'Opnieuw controleren' });
const melding = () => screen.queryByRole('status')?.textContent ?? null;

function toon(opToken = vi.fn()) {
  const r = render(<Captcha sitekey="0x4AAAAAAAAAAAAAAAAAAAAA" opToken={opToken} />);
  return { opToken, ...r };
}

describe('soortVan: de foutcodes van Cloudflare', () => {
  it.each([
    ['300030', 'netwerk', true], ['300010', 'netwerk', true], ['600010', 'netwerk', true],
    ['110600', 'vast', true], ['110620', 'vast', true], ['200500', 'laden', true],
    ['110100', 'instelling', false], ['110110', 'instelling', false], ['110200', 'instelling', false],
    ['400020', 'instelling', false], ['400070', 'instelling', false], ['200100', 'klok', false], ['', 'netwerk', true],
  ])('%s → %s (opnieuw: %s)', (code, soort, opnieuw) => {
    expect(soortVan(code)).toEqual({ soort, opnieuw });
  });
});

describe('Turnstile-herstel', () => {
  it('300030: eerst stil herstarten, daarna zichtbaar met melding en code; een token ruimt alles op', async () => {
    const { opToken } = toon();
    await act(async () => {});
    const w = laatste();
    for (let i = 0; i < AUTO_POGINGEN; i++) {
      await act(async () => { expect(w.opties['error-callback']('300030')).toBe(true); });
      expect(melding()).toBeNull();
      expect(knop()).toBeNull();
    }
    expect(w.resets).toBe(AUTO_POGINGEN);
    await act(async () => { w.opties['error-callback']('300030'); });
    expect(w.weg).toBe(true);
    expect(laatste().opties.appearance).toBe('always');
    expect(melding()).toBe(`${MELDING.netwerk} (code 300030)`);
    expect(knop()).toBeTruthy();
    expect(opToken).toHaveBeenLastCalledWith(null);
    await act(async () => { laatste().opties.callback('token-1'); });
    expect(opToken).toHaveBeenLastCalledWith('token-1');
    expect(melding()).toBeNull();
  });

  it('een vastgelopen widget zonder enig antwoord: na WACHT_MS stil herstarten, daarna de melding', async () => {
    vi.useFakeTimers();
    toon();
    await act(async () => {});
    const w = laatste();
    for (let i = 1; i <= AUTO_POGINGEN; i++) {
      await act(async () => { vi.advanceTimersByTime(WACHT_MS); });
      expect(w.resets).toBe(i);
      expect(melding()).toBeNull();
    }
    await act(async () => { vi.advanceTimersByTime(WACHT_MS); });
    expect(laatste().opties.appearance).toBe('always');
    expect(melding()).toBe(MELDING.vast);
    expect(knop()).toBeTruthy();
  });

  it('een token op tijd: de wekker herstart niets', async () => {
    vi.useFakeTimers();
    toon();
    await act(async () => {});
    const w = laatste();
    await act(async () => { w.opties.callback('token-snel'); });
    await act(async () => { vi.advanceTimersByTime(WACHT_MS * 4); });
    expect(w.resets).toBe(0);
    expect(w.weg).toBe(false);
    expect(melding()).toBeNull();
  });

  it('een vinkje of puzzel (interactief): de wekker stopt, de gebruiker krijgt de tijd', async () => {
    vi.useFakeTimers();
    toon();
    await act(async () => {});
    const w = laatste();
    await act(async () => { w.opties['before-interactive-callback'](); });
    await act(async () => { vi.advanceTimersByTime(WACHT_MS * 4); });
    expect(w.resets).toBe(0);
    expect(melding()).toBeNull();
  });

  it('time-out van de controle: alleen deze component herstart (Cloudflare niet), zoals bij vastlopen', async () => {
    toon();
    await act(async () => {});
    const w = laatste();
    expect(w.opties.retry).toBe('never');
    expect(w.opties['refresh-timeout']).toBe('never');
    await act(async () => { w.opties['timeout-callback'](); });
    expect(w.resets).toBe(1);
  });

  it('een fout in de instelling (110200): direct de melding, zonder stil herstarten', async () => {
    toon();
    await act(async () => {});
    const w = laatste();
    await act(async () => { w.opties['error-callback']('110200'); });
    expect(w.resets).toBe(0);
    expect(melding()).toBe(`${MELDING.instelling} (code 110200)`);
  });

  it('een niet-ondersteunde browser: direct de melding', async () => {
    toon();
    await act(async () => {});
    await act(async () => { laatste().opties['unsupported-callback'](); });
    expect(melding()).toBe(MELDING.browser);
  });

  it('"Opnieuw controleren" na de melding: een nieuwe zichtbare widget, en weer stille herstarts', async () => {
    toon();
    await act(async () => {});
    await act(async () => { for (let i = 0; i <= AUTO_POGINGEN; i++) widgets[0].opties['error-callback']('600010'); });
    const zichtbaar = laatste();
    await act(async () => { fireEvent.click(knop()!); });
    expect(zichtbaar.weg).toBe(true);
    const nieuw = laatste();
    expect(nieuw.opties.appearance).toBe('always');
    expect(melding()).toBeNull();
    await act(async () => { nieuw.opties['error-callback']('600010'); });
    expect(nieuw.resets).toBe(1);
    expect(melding()).toBeNull();
  });

  it('het script laadt niet: de melding en de knop', async () => {
    delete window.turnstile;
    const toegevoegd = vi.spyOn(document.head, 'appendChild');
    toon();
    const script = toegevoegd.mock.calls.map(c => c[0]).find((n): n is HTMLScriptElement => n instanceof HTMLScriptElement)!;
    await act(async () => { script.onerror?.(new Event('error')); });
    expect(melding()).toBe(MELDING.laden);
    expect(knop()).toBeTruthy();
    toegevoegd.mockRestore();
  });
});
