// Codex-review #127 (1b44fb8): mislukt het hernoemen van een notitieregel, dan blijft de nieuwe tekst bewaard.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Ctx, type AppContext } from '../src/lib/context';
import { MislukteInvoer } from '../src/lib/mislukte-invoer';
import type { NotitieRegel } from '../src/lib/types';
import { RegelRij } from '../src/screens/Notities';

const R: NotitieRegel = { id: 'r1', notitieId: 'n1', naam: 'Tent', volgorde: 1, afgevinkt: false, versie: 1 };

function opzet() {
  const open: ((v: string) => void)[] = [];
  const hernoem = vi.fn((..._a: unknown[]) => new Promise<string>(r => { open.push(r); }));
  const verwijder = vi.fn();
  const ctx = { mislukteInvoer: new MislukteInvoer(), notitieRegelHernoemen: hernoem, notitieRegelVerwijderen: verwijder, notitieRegelWissel: vi.fn() } as unknown as AppContext;
  const toon = () => render(<Ctx.Provider value={ctx}><ul><RegelRij r={R} /></ul></Ctx.Provider>);
  toon();
  const user = userEvent.setup();
  return {
    user, hernoem, toon, verwijder,
    pasAan: async (naam: string) => {
      await user.click(screen.getByRole('button', { name: 'Tent aanpassen' }));
      const veld = screen.getByRole('textbox', { name: 'Regel aanpassen' });
      await user.clear(veld); await user.type(veld, `${naam}{Enter}`);
    },
    antwoord: (i: number, u: 'ok' | 'fout' | 'conflict') => act(async () => { open[i](u); }),
    knop: (naam: string) => screen.queryByRole('button', { name: naam }),
  };
}

it.each(['fout', 'conflict'] as const)('mislukt (%s): de nieuwe tekst blijft staan, en opnieuw proberen verstuurt precies die', async uitkomst => {
  const o = opzet();
  await o.pasAan('Grote tent');
  await o.antwoord(0, uitkomst);
  expect(screen.getByRole('alert')).toHaveTextContent('Niet opgeslagen: Grote tent');
  await o.user.click(o.knop('Opnieuw proberen')!);
  expect(o.hernoem.mock.calls[1]).toEqual([R, 'Grote tent']);
  await o.antwoord(1, 'ok');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('weggaan voor het antwoord: bij terugkomen staat de tekst er nog', async () => {
  const o = opzet();
  await o.pasAan('Grote tent');
  cleanup();
  await o.antwoord(0, 'fout');
  o.toon();
  expect(screen.getByRole('alert')).toHaveTextContent('Grote tent');
});

it('twee keer aangepast: alleen de laatste tekst telt, ook als de eerste later mislukt', async () => {
  const o = opzet();
  await o.pasAan('Grote tent');
  await o.pasAan('Kleine tent');
  await o.antwoord(1, 'ok');
  await o.antwoord(0, 'fout');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('laten zoals het was: de melding gaat weg en er wordt niets verstuurd', async () => {
  const o = opzet();
  await o.pasAan('Grote tent');
  await o.antwoord(0, 'fout');
  await o.user.click(o.knop('Niet wijzigen')!);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(o.hernoem).toHaveBeenCalledTimes(1);
});
