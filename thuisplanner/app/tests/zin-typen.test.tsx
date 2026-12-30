// De + leest de zin bij elke toetsaanslag. Ook een halve zin ("op de") moet dus gewoon een voorstel geven, nooit een fout:
// een zin die met twee losse woordjes begon, liet de app vallen (gevonden op 17 december 2026).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { begrijp } from '../src/lib/zin';
import type { Lid } from '../src/lib/types';

const DAAN: Lid = { id: 'm-daan', naam: 'Daan', soort: 'kind', kleur: 'red', heeftAccount: false };
const b = (tekst: string) => begrijp(tekst, { vandaag: '2026-10-20', leden: [DAAN] });

describe('halverwege het typen: elke tussenstand geeft een voorstel', () => {
  it.each(['om de tafel zitten', 'op de fiets naar school met Daan', 'in het weekend bij oma', 'voor de vakantie met het gezin',
    'elke dinsdag tot en met 20 december', 'van 9 tot 10 in de tuin'])('%s', zin => {
    for (let n = 0; n <= zin.length; n++) expect(() => b(zin.slice(0, n)), zin.slice(0, n)).not.toThrow();
  });
  it('de hele zin blijft zoals hij was', () => {
    expect(b('op de')).toMatchObject({ soort: 'taak', datum: null, wie: [] });
    expect(b('op de fiets naar school met Daan')).toMatchObject({ soort: 'taak', titel: 'Op de fiets naar school', wie: ['m-daan'] });
  });
});

it('in de app: "op de fiets naar school" letter voor letter typen en bewaren', async () => {
  window.history.replaceState(null, '', '/?nu=2026-10-20T09:00#/vandaag');
  const user = userEvent.setup();
  const { container } = render(<App />);
  await user.click(container.querySelector<HTMLButtonElement>('.nav-plus')!);
  await user.type(screen.getByLabelText('Wat wil je toevoegen?'), 'op de fiets naar school');
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Toevoegen' }));
  expect(await screen.findByText(/Op de fiets naar school staat op de lijst voor later/)).toBeInTheDocument();
});
