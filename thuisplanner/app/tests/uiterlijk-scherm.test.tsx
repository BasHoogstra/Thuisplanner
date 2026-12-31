// Persoonlijke instellingen → Uiterlijk in de demo: kiezen werkt meteen, en herstellen zet het terug.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/?nu=2026-10-10T11:20#/instellingen');
});

it('kleur en donker kiezen, en alles herstellen', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Uiterlijk: Standaard' }));
  expect(window.location.hash).toBe('#/instellingen/uiterlijk');
  const kleur = within(screen.getByRole('group', { name: 'Kleur' }));
  expect(kleur.getByRole('radio', { name: 'Past bij de stijl' })).toBeChecked();
  await user.click(kleur.getByRole('radio', { name: 'Bordeaux' }));
  await user.click(screen.getByRole('radio', { name: 'Donker' }));
  await user.click(screen.getByRole('radio', { name: /^Samen/ }));
  expect(document.documentElement).toHaveAttribute('data-palet', 'bordeaux');
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');

  await user.click(screen.getByRole('button', { name: 'Persoonlijke instellingen' }));
  expect(screen.getByRole('button', { name: 'Uiterlijk: Samen' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Standaardinstellingen herstellen' }));
  expect(screen.getByRole('button', { name: 'Uiterlijk: Standaard' })).toBeInTheDocument();
  expect(screen.getByText('Je gebruikt de standaardinstellingen.')).toBeInTheDocument();
  expect(document.documentElement).not.toHaveAttribute('data-palet');
  expect(document.documentElement).not.toHaveAttribute('data-stijl');
  expect(document.documentElement).not.toHaveAttribute('data-theme');
});
