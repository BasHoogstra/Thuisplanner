import { expect, type FrameLocator, type Page } from '@playwright/test';

// Hulp voor de Agenda op iPhone en tablet (docs/thuisplanner-agenda.md). Op de laptop staan de vier weergaven naast elkaar.

type Weergave = 'Dag' | 'Week' | 'Maand' | 'Taken';

/**
 * Stap 4a: onder 960 px staat alleen de gekozen dag uitgebreid in beeld. Kies eerst die dag in de weekstrip.
 * dag: zoals de schermlezer hem noemt, bijvoorbeeld "zaterdag 17 oktober".
 */
export async function kiesDag(p: Page, dag: string): Promise<void> {
  const strip = p.getByRole('group', { name: 'Kies een dag' });
  if (await strip.isVisible()) await strip.getByRole('button', { name: new RegExp(`^${dag}(, vandaag)?:`) }).click();
}

/** Wacht tot de kop er staat; waar als die de vier tabbladen heeft (laptop), onwaar met de weergaveknop. */
async function metTabbladen(p: Page | FrameLocator): Promise<boolean> {
  const tabs = p.getByRole('tablist', { name: 'Weergave' });
  await expect(tabs.or(p.getByRole('button', { name: /^Weergave: / }))).toBeVisible();
  return tabs.isVisible();
}

/** Agenda 2.0: onder 960 px kies je de weergave via de knop "Weergave: …"; op de laptop met de tabbladen. */
export async function kiesWeergave(p: Page | FrameLocator, naam: Weergave): Promise<void> {
  if (await metTabbladen(p)) { await p.getByRole('tab', { name: naam, exact: true }).click(); return; }
  await p.getByRole('button', { name: /^Weergave: / }).click();
  await p.getByRole('dialog', { name: 'Weergave' }).getByRole('button', { name: new RegExp(`^${naam}`) }).click();
  await expect(p.getByRole('dialog', { name: 'Weergave' })).toHaveCount(0);
}

/** Welke weergave staat open? */
export async function weergaveIs(p: Page, naam: Weergave): Promise<void> {
  if (await metTabbladen(p)) await expect(p.getByRole('tab', { name: naam, exact: true })).toHaveAttribute('aria-selected', 'true');
  else await expect(p.getByRole('button', { name: `Weergave: ${naam}`, exact: true })).toBeVisible();
}

/** Het gezinsfilter: op de laptop een rij knoppen, daaronder een uitklapmenu ("Wiens agenda: …"). */
export async function kiesFilter(p: Page, naam: string): Promise<void> {
  if (await metTabbladen(p)) {
    const knop = p.getByRole('group', { name: 'Wiens agenda' }).getByRole('button', { name: naam, exact: true });
    if ((await knop.getAttribute('aria-pressed')) !== 'true') await knop.click();
  } else {
    await p.getByRole('button', { name: /^Wiens agenda: / }).click();
    await p.getByRole('dialog', { name: 'Wiens agenda' }).getByRole('button', { name: naam, exact: true }).click();
  }
  await filterIs(p, naam);
}

export async function filterIs(p: Page, naam: string): Promise<void> {
  if (await metTabbladen(p)) await expect(p.getByRole('group', { name: 'Wiens agenda' }).getByRole('button', { name: naam, exact: true })).toHaveAttribute('aria-pressed', 'true');
  else await expect(p.getByRole('button', { name: `Wiens agenda: ${naam}`, exact: true })).toBeVisible();
}

/** Van een dag in de maand naar het dagoverzicht: op de laptop één tik; daaronder eerst de dag kiezen, dan de dagnaam eronder. */
export async function openMaandDag(p: Page, dag: string): Promise<void> {
  await p.getByRole('cell').getByRole('button', { name: new RegExp(`^${dag}`) }).click();
  if (!(await metTabbladen(p))) await p.getByRole('button', { name: `Dagoverzicht ${dag}`, exact: true }).click();
  await weergaveIs(p, 'Dag');
}
