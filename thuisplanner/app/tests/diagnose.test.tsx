// Meer → Over deze app → Diagnose (P1): het sessielogboek leesbaar, en Kopieer (klembord, met een terugval).
import { fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { OverDezeApp } from '../src/components/Diagnose';
import { noteer } from '../src/lib/sessielogboek';

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Over deze app → Diagnose', () => {
  it('ingeklapt; open toont het logboek; zonder regels een rustige melding', async () => {
    render(<OverDezeApp />);
    expect(screen.getByRole('heading', { name: 'Over deze app' })).toBeInTheDocument();
    expect(screen.getByText('Nog geen regels.')).toBeInTheDocument();
    expect(screen.getByText('Diagnose').closest('details')).not.toHaveAttribute('open');
  });

  it('toont de regels en kopieert precies die tekst naar het klembord', async () => {
    await noteer({ soort: 'start', sessie: false, verloopt: null });
    await noteer({ soort: 'herstel', uitkomst: 'geen' });
    const schrijf = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: schrijf } });
    render(<OverDezeApp />);
    const logboek = screen.getByLabelText('Sessielogboek');
    expect(logboek.textContent).toMatch(/start: geen sessie[^\n]*\n[^\n]*herstel: geen/);
    fireEvent.click(screen.getByRole('button', { name: 'Kopieer' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Gekopieerd.');
    expect(schrijf).toHaveBeenCalledWith(logboek.textContent);
  });

  it('zonder klembord: terugval via een tekstvak; lukt ook dat niet, dan een eerlijke melding', async () => {
    await noteer({ soort: 'zichtbaar' });
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
    const kopie = vi.fn(() => true);
    Object.defineProperty(document, 'execCommand', { value: kopie, configurable: true });
    render(<OverDezeApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Kopieer' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Gekopieerd.');
    expect(kopie).toHaveBeenCalledWith('copy');
    kopie.mockReturnValue(false);
    fireEvent.click(screen.getByRole('button', { name: 'Kopieer' }));
    expect(await screen.findByText(/Kopiëren lukte niet/)).toBeInTheDocument();
  });
});
