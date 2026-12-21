// K-5 (UX-audit, december 2026): de uitleg onder de boodschappenlijst is er alleen voor wie de lijst nog niet kent. Een
// bezoek is hier: het scherm openen en weer verlaten. Het onthouden gebeurt op het toestel (localStorage).
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Ctx, type AppContext } from '../src/lib/context';
import { Boodschappen } from '../src/screens/Boodschappen';
import type { Boodschap } from '../src/lib/types';

const MELK: Boodschap = { id: 'b-melk', soort: 'boodschap', naam: 'Melk', afgevinkt: false };
const KAAS: Boodschap = { id: 'b-kaas', soort: 'boodschap', naam: 'Kaas', afgevinkt: false };

/** Het huishouden met zijn lijst, los van het scherm: de lijst blijft bestaan als je het scherm verlaat. */
function Huis() {
  const [items, zetItems] = useState<Boodschap[]>([MELK, KAAS]);
  const [open, zetOpen] = useState(true);
  const ctx = {
    staat: { items, koppelingen: [], vakanties: [], notities: [], notitieRegels: [], notitieKoppelingen: [] }, vandaag: '2026-12-16', lokaal: null,
    wissel: (id: string) => zetItems(r => r.map(x => (x.id === id ? { ...x, afgevinkt: !x.afgevinkt } : x))),
    verwijder: (ids: string[]) => zetItems(r => r.filter(x => !ids.includes(x.id))),
    voegBoodschappenToe: vi.fn(async () => []), openItem: vi.fn(),
  } as unknown as AppContext;
  return (
    <Ctx.Provider value={ctx}>
      <button type="button" onClick={() => zetOpen(x => !x)}>{open ? 'Verlaten' : 'Openen'}</button>
      {open && <Boodschappen />}
    </Ctx.Provider>
  );
}

const uitleg = () => screen.queryByText(/Tik op het rondje om af te vinken/);
async function nieuwBezoek(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Verlaten' }));
  expect(screen.queryByRole('heading', { level: 1, name: 'Boodschappen' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Openen' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Boodschappen' })).toBeInTheDocument();
}
beforeEach(() => localStorage.clear());

it('na gebruik: blijft staan tijdens het afvinken, is weg bij een volgend bezoek, ook na het leegmaken van het mandje', async () => {
  const user = userEvent.setup();
  render(<Huis />);
  expect(uitleg()).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /Melk/ }));
  expect(screen.getByRole('heading', { name: /In het mandje/ })).toBeInTheDocument();
  expect(uitleg()).toBeInTheDocument();   // niet weg terwijl je kijkt

  await nieuwBezoek(user);
  expect(uitleg()).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Mandje leegmaken' }));
  expect(screen.queryByRole('heading', { name: /In het mandje/ })).not.toBeInTheDocument();
  expect(uitleg()).not.toBeInTheDocument();
  await nieuwBezoek(user);
  expect(uitleg()).not.toBeInTheDocument();
});

it('tegenproef: zolang er niets is afgevinkt, staat de uitleg er bij elk bezoek', async () => {
  const user = userEvent.setup();
  render(<Huis />);
  expect(uitleg()).toBeInTheDocument();
  await nieuwBezoek(user);
  await nieuwBezoek(user);
  expect(uitleg()).toBeInTheDocument();
});
