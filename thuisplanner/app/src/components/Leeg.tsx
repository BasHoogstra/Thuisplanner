import type { ReactNode } from 'react';

/** Een lijst zonder inhoud: een rustig vlak dat zegt hoe het zit en wat je kunt doen, in plaats van een leeg scherm. */
export function Leeg({ icoon, titel, tekst }: { icoon: ReactNode; titel: string; tekst: string }) {
  return (
    <div className="leeg-kaart">
      <span className="rust-cirkel" aria-hidden="true">{icoon}</span>
      <p className="rust-titel">{titel}</p>
      <p className="rust-tekst">{tekst}</p>
    </div>
  );
}
