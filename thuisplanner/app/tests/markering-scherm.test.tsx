// Agenda 2.0, B: in de + lichten de herkende woorden op, onder de getypte letters. Schermlezers horen de kaart; de
// markering is alleen beeld (aria-hidden).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';

async function open() {
  window.history.replaceState(null, '', '/?nu=2026-10-20T09:00#/vandaag');
  const user = userEvent.setup();
  const { container } = render(<App />);
  await user.click(container.querySelector<HTMLButtonElement>('.nav-plus')!);
  return { user, container, veld: screen.getByLabelText('Wat wil je toevoegen?') };
}
const gemarkeerd = (c: HTMLElement) => [...c.querySelectorAll('.snel-spiegel mark')].map(m => m.textContent);

it('dag en tijd lichten op tijdens het typen; de titel niet; wissen haalt de markering weg', async () => {
  const { user, container, veld } = await open();
  const spiegel = container.querySelector('.snel-spiegel')!;
  expect(spiegel).toHaveAttribute('aria-hidden', 'true');
  await user.type(veld, 'morgen');
  expect(gemarkeerd(container)).toEqual(['morgen']);
  await user.type(veld, ' om 15:00 tandarts');
  expect(gemarkeerd(container)).toEqual(['morgen', 'om 15:00']);
  expect(spiegel.textContent?.replace('\u200b', '')).toBe('morgen om 15:00 tandarts');
  await user.clear(veld);
  expect(gemarkeerd(container)).toEqual([]);
});

it('een teruggezet onderdeel licht niet meer op', async () => {
  const { user, container, veld } = await open();
  await user.type(veld, 'morgen om 15:00 tandarts');
  await user.click(screen.getByRole('button', { name: /^Aanpassen/ }));
  await user.click(screen.getByRole('button', { name: /^Wanneer:/ }));
  await user.click(screen.getByRole('button', { name: 'Niet herkennen' }));
  expect(gemarkeerd(container)).toEqual(['om 15:00']);
});

it('privé licht niet meer op als je de afspraak toch deelt', async () => {
  const { user, container, veld } = await open();
  await user.type(veld, 'privé morgen 10:00 kapper');
  expect(gemarkeerd(container)).toContain('privé');
  await user.click(screen.getByRole('button', { name: /privé|Alleen voor jou/i, pressed: true }));
  expect(gemarkeerd(container)).not.toContain('privé');
  expect(gemarkeerd(container)).toEqual(['morgen', '10:00']);
});
