// Agenda 2.0, variant A: opzij vegen (lib/veeg.ts), los en zoals de Agenda het gebruikt.
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { useVeeg } from '../src/lib/veeg';

const punt = (x: number, y = 100) => ({ clientX: x, clientY: y });
/** Een aanraking van a naar b met één vinger. */
function veeg(el: Element, a: [number, number], b: [number, number]) {
  fireEvent.touchStart(el, { touches: [punt(...a)] });
  fireEvent.touchEnd(el, { touches: [], changedTouches: [punt(...b)] });
}

describe('useVeeg', () => {
  const doe = vi.fn();
  function Vlak() { return <div data-testid="vlak" {...useVeeg(doe)} />; }
  const vlak = () => screen.getByTestId('vlak');
  beforeEach(() => { doe.mockClear(); render(<Vlak />); });

  it('naar links is verder, naar rechts is terug', () => {
    veeg(vlak(), [200, 100], [100, 100]);
    expect(doe.mock.calls).toEqual([[1]]);
    veeg(vlak(), [100, 100], [200, 100]);
    expect(doe.mock.calls).toEqual([[1], [-1]]);
  });
  it('de drempel: 60 pixels is te weinig, 61 telt', () => {
    veeg(vlak(), [200, 100], [140, 100]);
    expect(doe).not.toHaveBeenCalled();
    veeg(vlak(), [200, 100], [139, 100]);
    expect(doe).toHaveBeenCalledTimes(1);
  });
  it('scrollen blijft scrollen: verticaal of te schuin telt niet', () => {
    veeg(vlak(), [200, 100], [200, 400]);
    veeg(vlak(), [200, 100], [100, 150]);
    expect(doe).not.toHaveBeenCalled();
    veeg(vlak(), [200, 100], [100, 149]);
    expect(doe).toHaveBeenCalledTimes(1);
  });
  it('een tweede vinger (zoomen) breekt de veeg af', () => {
    fireEvent.touchStart(vlak(), { touches: [punt(200)] });
    fireEvent.touchStart(vlak(), { touches: [punt(200), punt(300)] });
    fireEvent.touchEnd(vlak(), { touches: [punt(300)], changedTouches: [punt(50)] });
    fireEvent.touchEnd(vlak(), { touches: [], changedTouches: [punt(50)] });
    expect(doe).not.toHaveBeenCalled();
  });
  it('touchcancel breekt de veeg af', () => {
    fireEvent.touchStart(vlak(), { touches: [punt(200)] });
    fireEvent.touchCancel(vlak());
    fireEvent.touchEnd(vlak(), { touches: [], changedTouches: [punt(50)] });
    expect(doe).not.toHaveBeenCalled();
  });
});

it('in de Agenda: vegen over de dag is één dag, vegen over de strip is een week', async () => {
  window.history.replaceState(null, '', '/?nu=2026-10-10T11:20&agenda=a#/agenda');
  const user = userEvent.setup();
  render(<App />);
  // Via de dag in de maand, niet via "Weergave": zonder schermindeling (jsdom) is niet te zeggen welke maand bovenin staat.
  await user.click(within(screen.getByRole('region', { name: 'Oktober 2026' })).getByRole('button', { name: /^zaterdag 10 oktober/ }));
  const gekozen = () => within(screen.getByRole('group', { name: 'Kies een dag' })).getByRole('button', { pressed: true });
  expect(gekozen()).toHaveAccessibleName(/^zaterdag 10 oktober/);
  veeg(document.querySelector('.raster')!, [200, 100], [100, 100]);
  expect(gekozen()).toHaveAccessibleName(/^zondag 11 oktober/);
  veeg(gekozen(), [200, 100], [100, 100]);
  expect(gekozen()).toHaveAccessibleName(/^zondag 18 oktober/);
  veeg(gekozen(), [100, 100], [200, 100]);
  veeg(document.querySelector('.raster')!, [100, 100], [200, 100]);
  expect(gekozen()).toHaveAccessibleName(/^zaterdag 10 oktober/);
});
