import type { Page } from '@playwright/test';

/** Naar het scherm Meer. Op de telefoon opent de knop eerst het snelmenu; op een groot scherm gaat ze er meteen heen. */
export async function naarMeer(p: Page) {
  await p.getByRole('navigation', { name: 'Hoofdnavigatie' }).getByRole('link', { name: 'Meer' }).click();
  const alles = p.getByRole('dialog', { name: 'Snel naar' }).getByRole('button', { name: 'Alles in Meer' });
  await alles.or(p.getByRole('heading', { level: 1, name: 'Meer' })).first().waitFor();
  if (await alles.isVisible()) await alles.click();
}
