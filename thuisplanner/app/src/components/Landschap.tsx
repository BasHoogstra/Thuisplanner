import type { Vakantie } from '../lib/types';

export type Tafereel = 'kust' | 'sneeuw' | 'bergen' | 'heuvels';

/**
 * Welk getekend landschap bij een vakantie past: eerst op woorden in de naam of bestemming, anders op het seizoen. Het is
 * alleen sfeer: het wordt niet bewaard en zegt niets over de vakantie zelf.
 */
export function tafereelVan(v: Pick<Vakantie, 'naam' | 'bestemming' | 'vertrek'>): Tafereel {
  const t = `${v.naam} ${v.bestemming ?? ''}`.toLowerCase();
  if (/sneeuw|kerst/.test(t)) return 'sneeuw';
  if (/strand|\bzee\b|aan zee|\bkust|eiland/.test(t)) return 'kust';
  if (/\bski|wintersport|\bberg|alpen|dolomieten|pyreneeën/.test(t)) return 'bergen';
  const maand = v.vertrek ? Number(v.vertrek.slice(5, 7)) : 0;
  return maand === 12 || (maand >= 1 && maand <= 2) ? 'sneeuw' : maand >= 6 && maand <= 8 ? 'kust' : 'heuvels';
}

const KLEUR: Record<Tafereel, { lucht: [string, string]; zon: string }> = {
  kust: { lucht: ['#8ec9d8', '#fbe3c0'], zon: '#fff3cf' },
  sneeuw: { lucht: ['#9fb9d6', '#f3dfe2'], zon: '#fff8ec' },
  bergen: { lucht: ['#a9c8d9', '#fbe2c6'], zon: '#fff1cc' },
  heuvels: { lucht: ['#f0b98d', '#fce9c9'], zon: '#fff4d6' },
};

/** Een getekend landschap in plaats van een foto: geen externe afbeelding, scherp op elk scherm. Donker dempt het (app.css). */
export function Landschap({ soort, id }: { soort: Tafereel; id: string }) {
  const { lucht, zon } = KLEUR[soort], verloop = `lucht-${id}`;
  return (
    <svg className="landschap" viewBox="0 0 360 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs><linearGradient id={verloop} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lucht[0]} /><stop offset="1" stopColor={lucht[1]} /></linearGradient></defs>
      <rect width="360" height="160" fill={`url(#${verloop})`} />
      <circle cx="226" cy="72" r="32" fill={zon} opacity=".35" /><circle cx="226" cy="72" r="21" fill={zon} />
      {soort === 'kust' && <>
        <path d="M0 92h360v68H0z" fill="#4f9fb0" /><path d="M0 104c60-7 110 6 180 0s120-5 180 1v55H0z" fill="#3b8799" />
        <path d="M196 98h44M204 106h28M190 114h56" stroke="#fff3cf" strokeWidth="3" strokeLinecap="round" opacity=".55" />
        <path d="M0 138c70-20 150-22 230-8 50 8 90 6 130-2v32H0z" fill="#f2d7a4" /><path d="M0 150c90-14 190-10 360-2v12H0z" fill="#e6c388" />
        <path d="M108 96l16-34v34z" fill="#fffaf0" /><path d="M127 96V68l12 28z" fill="#f4e3d0" /><path d="M102 99h42l-7 9h-28z" fill="#a8512f" />
      </>}
      {soort === 'sneeuw' && <>
        <path d="M0 104c50-22 110-20 170-4s120 0 190-18v78H0z" fill="#b9cbe0" /><path d="M0 124c70-24 130-14 190-4s110-4 170-16v56H0z" fill="#dfe8f2" />
        <path d="M0 144c90-18 180-6 360-14v30H0z" fill="#fff" />
        <path d="M286 130l15-42 15 42zM290 113l11-32 11 32zM322 134l12-34 12 34zM30 140l13-38 13 38zM34 122l9-28 9 28z" fill="#3f6a63" />
        <path d="M301 81l5 14-5-3-5 3zM43 94l4 12-4-3-4 3z" fill="#fff" />
        <path d="M108 112h34v20h-34z" fill="#a8623f" /><path d="M102 114l23-19 23 19-4 3-19-15-19 15z" fill="#fff" /><path d="M120 119h10v9h-10z" fill="#ffe2a0" />
      </>}
      {soort === 'bergen' && <>
        <path d="M0 122L70 44l50 54 44-60 74 84 40-36 82 44v30H0z" fill="#7d98a8" /><path d="M70 44l20 22-12-3-9 8-14-6zM164 38l24 27-13-3-12 9-14-7z" fill="#fff" />
        <path d="M0 126c60-24 120-16 180-6s120-4 180-16v56H0z" fill="#6f9b78" /><path d="M0 146c80-18 190-4 360-14v28H0z" fill="#4c7d5f" />
      </>}
      {soort === 'heuvels' && <>
        <path d="M0 112c50-32 100-30 150-8s130 2 210-24v80H0z" fill="#b9a36c" /><path d="M0 130c70-30 130-22 200-8s110-2 160-16v54H0z" fill="#86995c" />
        <path d="M0 148c90-24 200-8 360-20v32H0z" fill="#5d7c4c" />
        <path d="M282 122c-7-14-5-32 0-40 5 8 7 26 0 40zM300 120c-6-12-4-27 0-34 4 7 6 22 0 34zM62 128c-6-13-5-30 0-38 5 8 6 25 0 38z" fill="#3e5c3c" />
        <path d="M118 112l14-10 14 10v13h-28z" fill="#f7ead2" /><path d="M114 113l18-13 18 13z" fill="#b5583a" />
      </>}
    </svg>
  );
}
