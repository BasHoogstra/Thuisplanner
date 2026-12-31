import { tafereelVan } from '../src/components/Landschap';

const v = (naam: string, vertrek: string | null = null, bestemming?: string) => tafereelVan({ naam, vertrek, bestemming });

it('het landschap past bij de naam of bestemming, anders bij het seizoen', () => {
  expect(v('Kerst op Texel', '2026-12-13')).toBe('sneeuw');
  expect(v('Skiën', '2027-02-20')).toBe('bergen');
  expect(v('Weekje weg', '2026-10-20', 'Huisje aan zee')).toBe('kust');
  expect(['2027-01-10', '2027-04-10', '2027-07-10'].map(d => v('Weg', d))).toEqual(['sneeuw', 'heuvels', 'kust']);
  expect(v('Noorwegen')).toBe('heuvels');
});
