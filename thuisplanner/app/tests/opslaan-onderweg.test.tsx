// Codex-review #127: wat er gebeurt zolang het opslaan nog onderweg is. Verder typen mag geen mislukte invoer kosten, nog eens
// klikken mag niets dubbel maken, en twee tikken op hetzelfde vinkje mogen elkaar niet inhalen.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EvenementItemVenster, EvenementVenster, LijstVenster } from '../src/components/EvenementVensters';
import { Ctx, type AppContext } from '../src/lib/context';
import { geheugenVoor } from '../src/lib/notitie';
import type { Evenement, EvenementItem, EvenementLijst, NotitieRegel } from '../src/lib/types';
import { ItemInvoer } from '../src/screens/Evenementen';
import { RegelRij } from '../src/screens/Notities';

const ctx = (extra: object) => ({
  staat: { evenementen: [], evenementLijsten: [], evenementItems: [], melding: null }, openEvenement: vi.fn(), lid: () => undefined, sluitMelding: vi.fn(), meld: vi.fn(), notitieGeheugen: geheugenVoor(null, 'm1'), ...extra,
}) as unknown as AppContext;
const LIJST: EvenementLijst = { id: 'l1', evenementId: 'e1', naam: 'Boodschappen', deadline: null, volgorde: 1 };
/** Een actie waarvan elk antwoord pas komt als de test het geeft. */
function traag<T>() {
  const open: ((v: T) => void)[] = [];
  const doe = vi.fn((..._a: unknown[]) => new Promise<T>(r => { open.push(r); }));
  return { doe, antwoord: (i: number, v: T) => act(async () => { open[i](v); }) };
}

describe('een item toevoegen en intussen verder typen', () => {
  function opzet() {
    const t = traag<string>();
    render(<Ctx.Provider value={ctx({ evenementItemToevoegen: t.doe })}><ItemInvoer l={LIJST} /></Ctx.Provider>);
    return { ...t, user: userEvent.setup(), veld: () => screen.getByLabelText('Item toevoegen aan Boodschappen') };
  }
  it('mislukt het opslaan, dan blijven het mislukte item en de nieuwe tekst allebei staan; opnieuw proberen stuurt het mislukte', async () => {
    const o = opzet();
    await o.user.type(o.veld(), 'Slingers{Enter}Taart');
    await o.antwoord(0, 'fout');
    expect(o.veld()).toHaveValue('Taart');
    expect(screen.getByRole('alert')).toHaveTextContent('Slingers');
    await o.user.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    expect(o.doe.mock.calls.map(c => c[1])).toEqual(['Slingers', 'Slingers']);
    await o.antwoord(1, 'ok');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(o.veld()).toHaveValue('Taart');
  });
  it('mislukken er twee, dan gaat er geen verloren', async () => {
    const o = opzet();
    await o.user.type(o.veld(), 'Slingers{Enter}Taart{Enter}');
    await act(async () => { await Promise.all([o.antwoord(0, 'fout'), o.antwoord(1, 'fout')]); });
    expect(screen.getByRole('alert')).toHaveTextContent('Niet opgeslagen: Slingers, Taart');
  });
  it('een mislukt item kun je ook laten vallen', async () => {
    const o = opzet();
    await o.user.type(o.veld(), 'Slingers{Enter}Taart');
    await o.antwoord(0, 'fout');
    await o.user.click(screen.getByRole('button', { name: 'Niet toevoegen' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(o.doe).toHaveBeenCalledTimes(1);
  });
});

describe('nog eens klikken bij een trage verbinding', () => {
  const dlg = () => within(screen.getByRole('dialog'));
  it.each([
    ['evenement maken', 'evenementToevoegen', null, 'Evenement maken', (s: () => void) => <EvenementVenster sluit={s} />],
    ['evenement aanpassen', 'evenementBijwerken', 'fout', 'Opslaan', (s: () => void) => <EvenementVenster bestaand={{ id: 'e1', naam: 'Feest', datum: '2026-12-20', versie: 1 } as Evenement} sluit={s} />],
    ['lijst maken', 'evenementLijstToevoegen', null, 'Lijst toevoegen', (s: () => void) => <LijstVenster evenementId="e1" sluit={s} />],
    ['item aanpassen', 'evenementItemHernoemen', 'fout', 'Opslaan', (s: () => void) => <EvenementItemVenster item={{ id: 'i1', evenementId: 'e1', lijstId: 'l1', naam: 'Taart', klaar: false } as EvenementItem} sluit={s} />],
  ])('%s: één keer opslaan; na een fout kan het opnieuw', async (_n, actie, fout, knop, venster) => {
    const t = traag<unknown>();
    const sluit = vi.fn();
    render(<Ctx.Provider value={ctx({ [actie]: t.doe })}>{venster(sluit)}</Ctx.Provider>);
    const user = userEvent.setup();
    const naam = dlg().getByLabelText('Naam');
    await user.clear(naam);
    await user.type(naam, 'Borrel');
    const datum = dlg().queryByLabelText('Datum');
    if (datum) { await user.clear(datum); await user.type(datum, '2026-12-31'); }
    await user.click(dlg().getByRole('button', { name: knop }));
    await user.click(dlg().getByRole('button', { name: knop }));
    await user.type(naam, '{Enter}');
    expect(t.doe).toHaveBeenCalledTimes(1);
    await t.antwoord(0, fout);
    expect(sluit).not.toHaveBeenCalled();
    await user.click(dlg().getByRole('button', { name: knop }));
    expect(t.doe).toHaveBeenCalledTimes(2);
  });
});

it('een notitieregel die nog synchroniseert, is niet opnieuw aan te tikken; daarna weer wel', async () => {
  const notitieRegelWissel = vi.fn();
  const regel = (r: Partial<NotitieRegel> = {}) => ({ id: 'r1', notitieId: 'n1', naam: 'Tent', volgorde: 1, afgevinkt: false, ...r }) as NotitieRegel;
  const rij = (r: NotitieRegel) => <Ctx.Provider value={ctx({ notitieRegelWissel })}><ul><RegelRij r={r} /></ul></Ctx.Provider>;
  const { rerender } = render(rij(regel({ sync: 'wachtend' })));
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Tent afvinken' }));
  expect(notitieRegelWissel).not.toHaveBeenCalled();
  rerender(rij(regel()));
  await user.click(screen.getByRole('button', { name: 'Tent afvinken' }));
  expect(notitieRegelWissel).toHaveBeenCalledTimes(1);
});
