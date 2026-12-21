// De focuslus van een venster (components/Venster.tsx), ook tijdens het opslaan (Venster `vast`, Codex op a378703): wat
// vastgezet is, telt niet mee; dan blijft alleen Sluiten over, en Tab ontsnapt nooit uit het venster.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Venster } from '../src/components/Venster';

// jsdom rekent geen opmaak: offsetParent is daar altijd null. Hier telt alles als zichtbaar.
const echt = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
beforeAll(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get() { return document.body; } }); });
afterAll(() => { if (echt) Object.defineProperty(HTMLElement.prototype, 'offsetParent', echt); });

const Proef = ({ vast }: { vast: boolean }) => (
  <>
    <button type="button">Buiten</button>
    <Venster titel="Proef" sluit={() => {}} vast={vast}>
      <input aria-label="Naam" />
      <button type="submit">Opslaan</button>
    </Venster>
  </>
);

describe('focuslus van een venster', () => {
  it('gewoon: Tab gaat rond langs Sluiten, het veld en Opslaan', async () => {
    render(<Proef vast={false} />);
    const user = userEvent.setup();
    screen.getByRole('button', { name: 'Sluiten' }).focus();
    await user.tab(); expect(screen.getByRole('textbox', { name: 'Naam' })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('button', { name: 'Opslaan' })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('button', { name: 'Sluiten' })).toHaveFocus();
  });

  it('tijdens het opslaan: alleen Sluiten; Tab en Shift+Tab blijven in het venster', async () => {
    const { rerender } = render(<Proef vast={false} />);
    const user = userEvent.setup();
    screen.getByRole('textbox', { name: 'Naam' }).focus();
    rerender(<Proef vast />);
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    await user.tab(); expect(screen.getByRole('button', { name: 'Sluiten' })).toHaveFocus();
    await user.tab(); expect(screen.getByRole('button', { name: 'Sluiten' })).toHaveFocus();
    await user.tab({ shift: true }); expect(screen.getByRole('button', { name: 'Sluiten' })).toHaveFocus();
  });
});
