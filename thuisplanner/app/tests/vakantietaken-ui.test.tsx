// P7c in de demo (docs/thuisplanner-vakantietaken-zichtbaarheid.md §3): de regel "In Agenda" met het keuzepaneel in het blok
// Voorbereidingen, de rij "In Agenda" in het taakvenster, de labels per taak en de teksten. Vaste demo-klok: woensdag
// 21 oktober 2026. Kerst op Texel vertrekt over 64 dagen (24 december), met "Fietsen reserveren" zonder datum; de standaard
// is 2 weken, dus in de Agenda vanaf 10 december. Frankrijk vertrekt over 9 dagen: die voorbereidingen staan er al.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';

const naar = (hash: string) => window.history.replaceState(null, '', `/?nu=2026-10-21T10:00${hash}`);
// Lange klikreeksen door meerdere schermen: onder volle parallelle belasting (de hele suite) ruim boven 20 s.
vi.setConfig({ testTimeout: 60_000 });
beforeEach(() => { naar('#/vakanties/v-texel'); try { localStorage.clear(); } catch { /* geen opslag */ } });

const blok = () => screen.getByRole('heading', { name: /^Voorbereidingen/ }).closest('section')!;
const rijVan = (titel: string) => screen.getByRole('button', { name: `${titel} openen` });

async function naarAgendaZonderDatum(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('link', { name: 'Agenda' }));
  const kop = await screen.findByRole('button', { name: /^Zonder datum/ });
  if (kop.getAttribute('aria-expanded') !== 'true') await user.click(kop);
  return kop.closest('section')!;
}

it('Texel: de stille regel, het label bij de taak, en niet in de Agenda of op het Overzicht', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' })).toHaveAttribute('aria-expanded', 'false');
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('in Agenda vanaf 10 dec');
  const zd = await naarAgendaZonderDatum(user);
  expect(zd).not.toHaveTextContent('Fietsen reserveren');
  // Frankrijk (over 9 dagen) staat er wel, met het vakantielabel.
  expect(within(zd).getByRole('button', { name: 'Kattenoppas vragen openen' })).toHaveTextContent('Frankrijk');
  await user.click(screen.getByRole('link', { name: 'Overzicht' }));
  expect(document.body).not.toHaveTextContent('Fietsen reserveren');
});

it('de standaard wijzigen: alles tegelijk, met één melding en Ongedaan maken (B3)', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }));
  expect(screen.getByText('In Agenda en op het Overzicht')).toBeInTheDocument();
  expect(screen.getByText('Met een eigen datum staat een taak in de kalender op die dag; in de lijsten vanaf dit moment, en altijd in de week ervoor.')).toBeInTheDocument();
  const keuzes = screen.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' });
  expect(within(keuzes).getAllByRole('button').map(b => b.textContent)).toEqual(['Direct', '1 maand', '2 weken', '1 week', '1 dag', 'Op de vertrekdag', 'Alleen bij de vakantie']);
  expect(within(keuzes).getByRole('button', { name: '2 weken' })).toHaveAttribute('aria-pressed', 'true');
  // Geen afwijkingen: geen regel "Ook op de standaard zetten".
  expect(screen.queryByRole('button', { name: 'Ook op de standaard zetten' })).not.toBeInTheDocument();
  await user.click(within(keuzes).getByRole('button', { name: 'Direct' }));
  expect(screen.getByRole('status')).toHaveTextContent('1 voorbereiding staat nu in de Agenda');
  expect(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · direct' })).toBeInTheDocument();
  expect(rijVan('Fietsen reserveren')).not.toHaveTextContent('in Agenda');
  await user.click(screen.getByRole('button', { name: 'Ongedaan maken' }));
  expect(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' })).toBeInTheDocument();
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('in Agenda vanaf 10 dec');
  // "1 week": de melding zegt wanneer.
  await user.click(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }));
  await user.click(within(screen.getByRole('group', { name: 'Taken zonder datum in de Agenda vanaf' })).getByRole('button', { name: '1 week' }));
  expect(screen.getByRole('status')).toHaveTextContent('1 voorbereiding verschijnt vanaf 17 dec in de Agenda');
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('in Agenda vanaf 17 dec');
});

it('de afwijking per taak in het taakvenster, en "Ook op de standaard zetten"', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(rijVan('Fietsen reserveren'));
  let d = screen.getByRole('dialog', { name: 'Taak' });
  const rij = within(d).getByRole('button', { name: /^In Agenda/ });
  expect(rij).toHaveTextContent('Zoals de vakantie (vanaf 10 dec)');
  await user.click(rij);
  const keuzes = within(d).getByRole('group', { name: 'In Agenda vanaf' });
  expect(within(keuzes).getAllByRole('button').map(b => b.textContent)).toEqual(['Zoals de vakantie', 'Direct', '1 maand', '2 weken', '1 week', '1 dag', 'Op de vertrekdag', 'Alleen bij de vakantie']);
  expect(within(keuzes).getByRole('button', { name: 'Zoals de vakantie' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(within(keuzes).getByRole('button', { name: 'Direct' }));
  expect(within(d).getByRole('button', { name: /^In Agenda/ })).toHaveTextContent('Direct');
  await user.click(within(d).getByRole('button', { name: 'Opslaan' }));
  expect(rijVan('Fietsen reserveren')).not.toHaveTextContent('in Agenda');
  // In de Agenda en weer terug.
  let zd = await naarAgendaZonderDatum(user);
  expect(within(zd).getByRole('button', { name: 'Fietsen reserveren openen' })).toHaveTextContent('Kerst op Texel');
  await user.click(screen.getByRole('link', { name: 'Meer' }));
  await user.click(screen.getByRole('button', { name: /^Vakanties/ }));
  await user.click(screen.getByRole('button', { name: /^Kerst op Texel/ }));
  // Het paneel meldt de afwijking; "Ook op de standaard zetten" zet haar terug.
  await user.click(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek' }));
  expect(screen.getByText(/1 voorbereiding heeft een eigen keuze/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Ook op de standaard zetten' }));
  expect(screen.getByRole('status')).toHaveTextContent('1 voorbereiding volgt weer de vakantie');
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('in Agenda vanaf 10 dec');
  zd = await naarAgendaZonderDatum(user);
  expect(zd).not.toHaveTextContent('Fietsen reserveren');
  // Besluit 30 november: ook met een datum geldt de keuze (in de lijsten), dus de rij blijft staan.
  naar('#/vakanties/v-texel');
  await user.click(screen.getByRole('link', { name: 'Meer' }));
  await user.click(screen.getByRole('button', { name: /^Vakanties/ }));
  await user.click(screen.getByRole('button', { name: /^Kerst op Texel/ }));
  await user.click(rijVan('Fietsen reserveren'));
  d = screen.getByRole('dialog', { name: 'Taak' });
  await user.click(within(d).getByRole('button', { name: /^Dag/ }));
  await user.click(within(d).getByRole('button', { name: 'Morgen' }));
  expect(within(d).getByRole('button', { name: /^In Agenda/ })).toHaveTextContent('Zoals de vakantie (vanaf 10 dec)');
});

it('een afwijking blijft bewaard als de taak een datum krijgt, en geldt weer zonder datum; loskoppelen maakt haar leeg', async () => {
  const user = userEvent.setup();
  render(<App />);
  const zet = async (stap: (d: HTMLElement) => Promise<void>) => {
    await user.click(rijVan('Fietsen reserveren'));
    const d = screen.getByRole('dialog', { name: 'Taak' });
    await stap(d);
    await user.click(within(d).getByRole('button', { name: 'Opslaan' }));
  };
  await zet(async d => {
    await user.click(within(d).getByRole('button', { name: /^In Agenda/ }));
    await user.click(within(within(d).getByRole('group', { name: 'In Agenda vanaf' })).getByRole('button', { name: 'Alleen bij de vakantie' }));
  });
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('alleen hier');
  await zet(async d => { await user.click(within(d).getByRole('button', { name: /^Dag/ })); await user.click(within(d).getByRole('button', { name: 'Morgen' })); });
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('Morgen');
  await zet(async d => { await user.click(within(d).getByRole('button', { name: /^Dag/ })); await user.click(within(d).getByRole('button', { name: 'Geen datum' })); });
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('alleen hier');
  // Loskoppelen ("Geen"): een gewone taak zonder datum, zonder afwijking.
  await zet(async d => {
    await user.click(within(d).getByRole('button', { name: /^Vakantie/ }));
    await user.click(within(within(d).getByRole('group', { name: 'Hoort bij vakantie' })).getByRole('button', { name: 'Geen' }));
    expect(within(d).queryByRole('button', { name: /^In Agenda/ })).not.toBeInTheDocument();
  });
  const zd = await naarAgendaZonderDatum(user);
  expect(within(zd).getByRole('button', { name: 'Fietsen reserveren openen' })).not.toHaveTextContent('Kerst op Texel');
});

it('toevoegen: de melding zegt waar de taak heen gaat; zonder vertrekdatum wacht de keuze (B4)', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByRole('textbox', { name: 'Voorbereiding toevoegen' }), 'Veerboot boeken{Enter}');
  expect(screen.getByRole('status')).toHaveTextContent('Veerboot boeken staat bij de voorbereidingen · in de Agenda vanaf 10 dec');
  expect(rijVan('Veerboot boeken')).toHaveTextContent('in Agenda vanaf 10 dec');
  // Noorwegen: nog geen vertrekdatum, geen voorbereidingen.
  naar('#/vakanties/v-noorwegen');
  await user.click(screen.getByRole('link', { name: 'Meer' }));
  await user.click(screen.getByRole('button', { name: /^Vakanties/ }));
  await user.click(screen.getByRole('button', { name: /^Noorwegen/ }));
  expect(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek (zodra er een vertrekdatum is)' })).toBeInTheDocument();
  expect(within(blok()).getByText('Wat moet er vóór vertrek gebeuren? Het verschijnt twee weken vóór vertrek ook in de Agenda.')).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: 'Voorbereiding toevoegen' }), 'Visum{Enter}');
  expect(screen.getByRole('status')).toHaveTextContent('Visum staat bij de voorbereidingen · in de Agenda zodra er een vertrekdatum is');
  expect(rijVan('Visum')).toHaveTextContent('in Agenda zodra er een vertrekdatum is');
});

it('een nieuwe vakantie begint op 2 weken (B2); het venster "Nieuwe vakantie" heeft geen extra veld', async () => {
  naar('#/vakanties');
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Nieuwe vakantie' }));
  const v = screen.getByRole('dialog', { name: 'Nieuwe vakantie' });
  expect(within(v).queryByText(/In Agenda/)).not.toBeInTheDocument();
  await user.type(within(v).getByLabelText('Naam'), 'Zweden');
  await user.click(within(v).getByRole('button', { name: 'Vakantie toevoegen' }));
  expect(within(blok()).getByRole('button', { name: 'Vakantietaken in Agenda en Overzicht · 2 weken vóór vertrek (zodra er een vertrekdatum is)' })).toBeInTheDocument();
});

it('regressie acceptatietest 30 nov: een voorbereiding mét eigen datum wacht in de lijsten op het moment van de vakantie', async () => {
  // Texel vertrekt 24 december (standaard 2 weken: vanaf 10 december). "Fietsen reserveren" krijgt 20 december als datum.
  const user = userEvent.setup();
  render(<App />);
  await user.click(rijVan('Fietsen reserveren'));
  const d = screen.getByRole('dialog', { name: 'Taak' });
  await user.click(within(d).getByRole('button', { name: /^Dag/ }));
  await user.type(within(d).getByLabelText('Andere datum'), '2026-12-20');
  expect(within(d).getByRole('button', { name: /^In Agenda/ })).toHaveTextContent('Zoals de vakantie (vanaf 10 dec)');
  await user.click(within(d).getByRole('button', { name: 'Opslaan' }));
  // Bij de vakantie: altijd, met de datum.
  expect(rijVan('Fietsen reserveren')).toHaveTextContent('20 dec');
  // Agenda → Taken: niet bij Komende dagen; Overzicht: niet (ook niet in de telregel als "later").
  await user.click(screen.getByRole('link', { name: 'Agenda' }));
  await user.click(screen.getByRole('tab', { name: /^Taken$/ }));
  expect(document.querySelector('.taken-weergave')).not.toHaveTextContent('Fietsen reserveren');
  await user.click(screen.getByRole('link', { name: 'Overzicht' }));
  expect(document.querySelector('.overzicht')).not.toHaveTextContent('Fietsen reserveren');
  // In de kalender staat ze wel op haar dag (de weekweergave van 20 december).
  await user.click(screen.getByRole('link', { name: 'Agenda' }));
  await user.click(screen.getByRole('tab', { name: /^Week$/ }));
  for (let i = 0; i < 8; i++) await user.click(screen.getByRole("button", { name: "Volgende week" }));
  expect(screen.getByRole('button', { name: 'Fietsen reserveren openen' })).toBeInTheDocument();
});
