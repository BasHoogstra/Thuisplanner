import { describe, expect, it } from 'vitest';
import type { Bewaard } from '../src/lib/acties';
import { geheugenVoor, type NotitieGeheugen } from '../src/lib/notitie';
import { NotitieEditor, type Concept } from '../src/lib/notitie-editor';

// De toestandsmachine achter de notitiepagina: elke overgang, en de regel dat het geheugen en het scherm gelijk blijven
// en dat getypte tekst nooit verloren gaat (review #112, vierde ronde).

type Server = { titel: string; tekst: string; zichtbaarheid: 'huishouden' | 'prive'; versie: number };
const server = (tekst = 'oud', versie = 1): Server => ({ titel: 'Lijst', tekst, zichtbaarheid: 'huishouden', versie });
const tik = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

/** Een opslagactie die je zelf laat slagen of mislukken. */
function balie() {
  const wacht: ((b: Bewaard) => void)[] = [];
  const aanroepen: { concept: Concept; versie: number | undefined }[] = [];
  const opslaan = (concept: Concept, versie: number | undefined) => new Promise<Bewaard>(res => { aanroepen.push({ concept, versie }); wacht.push(res); });
  return { opslaan, aanroepen, los: (b: Bewaard) => { const r = wacht.shift(); if (!r) throw new Error('geen opslagactie onderweg'); r(b); }, onderweg: () => wacht.length };
}

function maak(g: NotitieGeheugen, s: Server, b: ReturnType<typeof balie>) {
  return NotitieEditor.voor(g, 'n1', s, b.opslaan, () => {});
}

/** Geheugen en scherm zijn gelijk: een geblokkeerd concept staat er precies zo in, anders staat er niets. */
function gelijk(ed: NotitieEditor, g: NotitieGeheugen) {
  const e = g.concepten.get('n1');
  if (ed.geblokkeerd) {
    expect(e, 'geblokkeerd concept ontbreekt in het geheugen').toBeDefined();
    expect(e!.concept).toEqual(ed.concept);
    expect(e!.status).toBe(ed.status);
    expect(e!.versie).toBe(ed.versie);
  } else expect(e, 'geheugen bevat een concept dat niet (meer) geblokkeerd is').toBeUndefined();
}

describe('NotitieEditor: tekst blijft na een opslagfout', () => {
  for (const uitkomst of ['fout', 'conflict'] as const) {
    it(`${uitkomst}, daarna verder typen, weggaan en terugkomen: de laatste tekst staat er, met de herstelknop`, async () => {
      const g = geheugenVoor(null, 'lid'), b = balie();
      const ed = maak(g, server(), b);
      ed.wijzig({ tekst: 'a' });
      const p = ed.bewaar();
      b.los({ uitkomst });
      await p;
      expect(ed.status).toBe(uitkomst);
      ed.wijzig({ tekst: 'ab' });
      ed.wijzig({ tekst: 'abc' });
      gelijk(ed, g);
      void ed.weg();
      const terug = maak(g, server(), b);
      expect(terug.concept.tekst).toBe('abc');
      expect(terug.status).toBe(uitkomst);
      expect(terug.geblokkeerd).toBe(true);
      gelijk(terug, g);
    });
  }

  it('typen terwijl de opslag nog loopt en dan faalt: ook die tekst blijft', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server(), b);
    ed.wijzig({ tekst: 'a' });
    const p = ed.bewaar();
    ed.wijzig({ tekst: 'ab' });
    b.los({ uitkomst: 'fout' });
    await p;
    expect(ed.concept.tekst).toBe('ab');
    gelijk(ed, g);
    expect(maak(g, server(), b).concept.tekst).toBe('ab');
  });

  it('typen terwijl de opslag nog loopt en dan slaagt: een tweede opslag met de nieuwste tekst en versie', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 1), b);
    ed.wijzig({ tekst: 'a' });
    const p = ed.bewaar();
    ed.wijzig({ tekst: 'ab' });
    b.los({ uitkomst: 'ok', versie: 2 });
    await p; await tik();
    expect(b.aanroepen[1]).toEqual({ concept: expect.objectContaining({ tekst: 'ab' }), versie: 2 });
    b.los({ uitkomst: 'ok', versie: 3 });
    await tik();
    expect(ed.status).toBe('bewaard');
    gelijk(ed, g);
  });

  it('weggaan terwijl de opslag loopt en mislukt: het concept staat daarna in het geheugen, ook voor een nieuwe pagina', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server(), b);
    ed.wijzig({ tekst: 'onderweg' });
    void ed.weg();   // start de opslag
    expect(b.onderweg()).toBe(1);
    b.los({ uitkomst: 'conflict' });
    await tik();
    gelijk(ed, g);
    expect(maak(g, server(), b).concept.tekst).toBe('onderweg');
  });

  it('weggaan en direct terugkomen terwijl de opslag nog loopt: dezelfde editor, niets verouderds in het geheugen', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server(), b);
    ed.wijzig({ tekst: 'onderweg' });
    void ed.weg();
    const terug = maak(g, server('oud', 1), b);
    expect(terug).toBe(ed);
    terug.wijzig({ tekst: 'onderweg, verder' });
    b.los({ uitkomst: 'fout' });
    await tik();
    expect(terug.concept.tekst).toBe('onderweg, verder');
    gelijk(terug, g);
  });

  it('weggaan terwijl de opslag loopt en slaagt: niets blijft achter', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server(), b);
    ed.wijzig({ tekst: 'klaar' });
    void ed.weg();
    b.los({ uitkomst: 'ok', versie: 2 });
    await tik();
    gelijk(ed, g);
    expect(g.concepten.size).toBe(0);
  });
});

describe('NotitieEditor: de keuzes na een fout of conflict', () => {
  it('"Opnieuw proberen" na een fout gebruikt de oude versie; slaagt het, dan is het geheugen leeg', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 4), b);
    ed.wijzig({ tekst: 'mijn' });
    let p = ed.bewaar(); b.los({ uitkomst: 'fout' }); await p;
    p = ed.mijnBewaren(server('van een ander', 6));
    expect(b.aanroepen[1].versie).toBe(4);
    expect(g.concepten.size).toBe(0);
    b.los({ uitkomst: 'ok', versie: 5 }); await p;
    gelijk(ed, g);
    expect(ed.status).toBe('bewaard');
  });

  it('"Mijn tekst bewaren" na een conflict bouwt voort op de nieuwste serverversie; mislukt het opnieuw, dan blijft het concept', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 4), b);
    ed.wijzig({ tekst: 'mijn' });
    let p = ed.bewaar(); b.los({ uitkomst: 'conflict' }); await p;
    p = ed.mijnBewaren(server('van een ander', 6));
    expect(b.aanroepen[1].versie).toBe(6);
    b.los({ uitkomst: 'fout' }); await p;
    expect(ed.status).toBe('fout');
    gelijk(ed, g);
    expect(g.concepten.get('n1')!.concept.tekst).toBe('mijn');
  });

  it('"Die van de ander tonen": je concept vervalt en het geheugen is leeg', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 4), b);
    ed.wijzig({ tekst: 'mijn' });
    const p = ed.bewaar(); b.los({ uitkomst: 'conflict' }); await p;
    ed.andereTonen(server('van een ander', 6));
    expect(ed.concept.tekst).toBe('van een ander');
    expect(ed.versie).toBe(6);
    expect(ed.status).toBe('bewaard');
    gelijk(ed, g);
    ed.wijzig({ tekst: 'nieuw' });
    expect(ed.status).toBe('wacht');
    gelijk(ed, g);
  });

  it('terugkomen na een conflict en dan "Mijn tekst bewaren": de serverversie van dat moment', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 4), b);
    ed.wijzig({ tekst: 'mijn' });
    const p = ed.bewaar(); b.los({ uitkomst: 'conflict' }); await p;
    const terug = maak(g, server('van een ander', 7), b);
    void terug.mijnBewaren(server('van een ander', 7));
    expect(b.aanroepen[1].versie).toBe(7);
    expect(b.aanroepen[1].concept.tekst).toBe('mijn');
  });
});

describe('NotitieEditor: serverwijzigingen van anderen', () => {
  it('worden overgenomen als er niets openstaat, nooit over een concept of een lopende opslag heen', async () => {
    const g = geheugenVoor(null, 'lid'), b = balie();
    const ed = maak(g, server('oud', 1), b);
    expect(ed.neemOver(server('nieuw', 2))).toBe(true);
    expect(ed.concept.tekst).toBe('nieuw');
    ed.wijzig({ tekst: 'mijn' });
    expect(ed.neemOver(server('weer nieuw', 3))).toBe(false);
    const p = ed.bewaar();
    expect(ed.neemOver(server('weer nieuw', 3))).toBe(false);
    b.los({ uitkomst: 'fout' }); await p;
    expect(ed.neemOver(server('weer nieuw', 3))).toBe(false);
    expect(ed.concept.tekst).toBe('mijn');
    gelijk(ed, g);
  });
});

// Willekeurige reeksen van alles wat de gebruiker en het netwerk kunnen doen, met een vaste startwaarde. Na elke stap: het
// geheugen en het scherm zijn gelijk, en de laatst getypte tekst staat er nog (tenzij je bewust die van de ander koos).
describe('NotitieEditor: willekeurige reeksen', () => {
  function rng(zaad: number) { let x = zaad; return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; }; }

  for (let zaad = 1; zaad <= 120; zaad++) {
    it(`reeks ${zaad}`, async () => {
      const r = rng(zaad);
      const g = geheugenVoor(null, 'lid'), b = balie();
      let srv = server('oud', 1);
      let ed = maak(g, srv, b);
      let laatst = ed.concept.tekst, n = 0;
      for (let stap = 0; stap < 60; stap++) {
        const kans = r();
        if (kans < 0.3) { laatst = `t${n++}`; ed.wijzig({ tekst: laatst }); }
        else if (kans < 0.4) void ed.bewaar();
        else if (kans < 0.6 && b.onderweg()) {
          const u = r();
          if (u < 0.5) { srv = { ...srv, tekst: ed.concept.tekst, versie: srv.versie + 1 }; b.los({ uitkomst: 'ok', versie: srv.versie }); }
          else b.los({ uitkomst: u < 0.75 ? 'fout' : 'conflict' });
          await tik();
        }
        else if (kans < 0.7 && ed.geblokkeerd) { void ed.mijnBewaren(srv); }
        else if (kans < 0.75 && ed.geblokkeerd) { ed.andereTonen(srv); laatst = ed.concept.tekst; }
        else if (kans < 0.82) { srv = { ...srv, tekst: `ander${n++}`, versie: srv.versie + 1 }; if (ed.neemOver(srv)) laatst = ed.concept.tekst; }
        else if (kans < 0.95) { void ed.weg(); ed = maak(g, srv, b); }   // wegnavigeren en terugkomen
        else { void ed.weg(); }
        gelijk(ed, g);
        expect(ed.concept.tekst).toBe(laatst);
      }
    });
  }
});
