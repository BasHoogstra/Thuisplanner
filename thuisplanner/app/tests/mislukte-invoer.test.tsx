// Codex-review #127 (70d47eb): twee regels of items snel na elkaar, en het opslaan mislukt. Alles komt terug, in de volgorde van
// invoeren, ook als je intussen wegging. Opnieuw proberen stuurt elke invoer apart en ongewijzigd: daaraan hangt de vaste UUID.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Ctx, type AppContext } from '../src/lib/context';
import { MislukteInvoer } from '../src/lib/mislukte-invoer';
import { geheugenVoor } from '../src/lib/notitie';
import type { EvenementLijst, Notitie } from '../src/lib/types';
import { ItemInvoer } from '../src/screens/Evenementen';
import { Regels } from '../src/screens/Notities';

const LIJST = { id: 'l1', evenementId: 'e1', naam: 'Boodschappen', deadline: null, volgorde: 1 } as EvenementLijst;
const NOTITIE = { id: 'n1', titel: 'Kamperen', tekst: '', zichtbaarheid: 'huishouden' } as unknown as Notitie;

describe.each([
  ['notitieregels', 'Regel toevoegen', (ok: boolean) => ok],
  ['evenementitems', 'Item toevoegen aan Boodschappen', (ok: boolean) => (ok ? 'ok' : 'fout')],
] as const)('%s', (soort, label, uitkomst) => {
  function opzet() {
    const open: ((v: unknown) => void)[] = [];
    const doe = vi.fn((..._a: unknown[]) => new Promise(r => { open.push(r); }));
    let geheugen = geheugenVoor(null, 'lid-eva');
    // Zoals App.tsx: één lijst met mislukte invoer per lid, buiten de schermen.
    let invoer = new MislukteInvoer();
    const scherm = () => {
      const ctx = { staat: { notitieRegels: [], evenementItems: [], melding: null }, meld: vi.fn(), notitieGeheugen: geheugen, mislukteInvoer: invoer,
        notitieRegelsToevoegen: doe, evenementItemToevoegen: doe } as unknown as AppContext;
      return <Ctx.Provider value={ctx}>{soort === 'notitieregels' ? <Regels n={NOTITIE} /> : <ItemInvoer l={LIJST} />}</Ctx.Provider>;
    };
    render(scherm());
    const veld = () => screen.getByRole<HTMLInputElement>('textbox', { name: label });
    return {
      user: userEvent.setup(), veld,
      weg: () => cleanup(),
      terug: () => { render(scherm()); },
      anderLid: () => { geheugen = geheugenVoor(geheugen, 'lid-thomas'); invoer = new MislukteInvoer(); },
      antwoord: (i: number, ok: boolean) => act(async () => { open[i](uitkomst(ok)); }),
      /** Wat er van de mislukte invoer te zien is, in het veld of ernaast. */
      staat: () => `${screen.queryByRole('alert')?.querySelector('p')?.textContent ?? ''} ${veld().value}`,
      verstuurd: () => doe.mock.calls.map(c => ([] as string[]).concat(c[1] as string | string[]).join('+')),
    };
  }
  const tweeInvoeren = async () => { const o = opzet(); await o.user.type(o.veld(), 'Tent{Enter}Lamp{Enter}'); return o; };

  it.each([['op volgorde', [0, 1]], ['omgekeerd', [1, 0]]] as const)('blijven: beide mislukt (antwoorden %s), beide terug op volgorde', async (_n, volgorde) => {
    const o = await tweeInvoeren();
    for (const i of volgorde) await o.antwoord(i, false);
    expect(o.staat()).toMatch(/Tent.*Lamp/);
  });

  it.each([['op volgorde', [0, 1]], ['omgekeerd', [1, 0]]] as const)('weggaan voor de antwoorden (%s): bij terugkomen staan beide er, op volgorde', async (_n, volgorde) => {
    const o = await tweeInvoeren();
    o.weg();
    for (const i of volgorde) await o.antwoord(i, false);
    o.terug();
    expect(o.staat()).toMatch(/Tent.*Lamp/);
  });

  it('eerst mislukt, dan weggaan, dan mislukt de tweede: beide terug, en nog eens weggaan kost niets', async () => {
    const o = await tweeInvoeren();
    await o.antwoord(0, false);
    o.weg();
    await o.antwoord(1, false);
    o.terug();
    o.weg();
    o.terug();
    expect(o.staat()).toMatch(/Tent.*Lamp/);
  });

  it('al terug als de antwoorden komen: ze verschijnen meteen', async () => {
    const o = await tweeInvoeren();
    o.weg();
    o.terug();
    await o.antwoord(0, false);
    await o.antwoord(1, false);
    expect(o.staat()).toMatch(/Tent.*Lamp/);
  });

  it('alleen wat mislukte komt terug; wat je intussen typt blijft staan', async () => {
    const o = await tweeInvoeren();
    await o.user.type(o.veld(), 'Stoel');
    await o.antwoord(0, true);
    await o.antwoord(1, false);
    expect(o.veld()).toHaveValue('Stoel');
    expect(screen.getByRole('alert')).toHaveTextContent('Lamp');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Tent');
  });

  it('opnieuw proberen stuurt elke invoer apart en ongewijzigd; mislukt het weer, dan blijft de volgorde', async () => {
    const o = await tweeInvoeren();
    await o.antwoord(0, false);
    await o.antwoord(1, false);
    await o.user.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(o.verstuurd()).toEqual(['Tent', 'Lamp', 'Tent', 'Lamp']);
    o.weg();
    await o.antwoord(3, false);
    await o.antwoord(2, false);
    o.terug();
    expect(o.staat()).toMatch(/Tent.*Lamp/);
    await o.user.click(screen.getByRole('button', { name: 'Niet toevoegen' }));
    expect(o.staat()).not.toMatch(/Tent|Lamp/);
  });

  it('een ander lid ziet de mislukte invoer niet, ook niet als het antwoord later komt', async () => {
    const o = await tweeInvoeren();
    await o.antwoord(0, false);
    o.weg();
    o.anderLid();
    await o.antwoord(1, false);
    o.terug();
    expect(o.staat()).not.toMatch(/Tent|Lamp/);
  });
});
