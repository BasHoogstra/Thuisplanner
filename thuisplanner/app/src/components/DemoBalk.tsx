import { Bovenbalk } from './Bovenbalk';

/** "Demo" staat er altijd, klein: dit zijn verzonnen gegevens. De uitleg staat in het accountmenu en bij Meer. */
export function DemoBalk() {
  return <Bovenbalk label="Demo" menu={<p className="menu-wie">Fictief gezin · niets wordt opgeslagen</p>} />;
}
