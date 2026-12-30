import type { ReactNode } from 'react';

/** Een tegel op Meer en in het snelmenu: icoon, naam en wat er nu speelt. */
export function MeerTegel({ icoon, vlak, titel, sub, doe }: { icoon: ReactNode; vlak: 'a' | 'b' | 'c' | 'd'; titel: string; sub: string; doe: () => void }) {
  return (
    <li>
      <button type="button" className={`meer-tegel vlak-${vlak}`} onClick={doe} aria-label={`${titel}: ${sub}`}>
        <span className="meer-tegel-icoon" aria-hidden="true">{icoon}</span>
        <span className="meer-tegel-naam">{titel}</span>
        <span className="meer-tegel-sub">{sub}</span>
      </button>
    </li>
  );
}
