// Pushmeldingen fase 1 (ontwerp §8, acceptatie 5) tegen de LOKALE stack, voor de integratie (spoor 1d): aanzetten
// registreert dit toestel bij de server; uitloggen haalt het eerst weg (unregister_push_device) en zegt het abonnement
// op, en pas dan het account af. Toestemming en abonnement zijn nagebootst (e2e-meldingen/hulp.ts): een testbrowser heeft
// geen pushdienst. Fictief gezin (scripts/lokaal.mjs).
//
// Draait alleen met VITE_MELDINGEN=aan en VITE_VOORKEUREN=aan in de build, een publieke test-VAPID-sleutel
// (VITE_VAPID_PUBLIC_KEY) en de meldingenmigratie van spoor 1a in de lokale database, met Eva in de lijst van accounts
// die meedoen (meldingen_config). Zonder die schakelaar: overgeslagen.
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { alsEva, nav, SYNC } from './hulp';
import { nabootsen, proefStand } from '../e2e-meldingen/hulp';

test.skip(process.env.VITE_MELDINGEN !== 'aan', 'Meldingen staan uit (VITE_MELDINGEN)');
test.beforeAll(() => { execFileSync('node', ['scripts/lokaal.mjs', 'seed'], { stdio: 'ignore' }); });

test('aanzetten registreert dit toestel; uitloggen haalt het eerst weg en zegt het abonnement op', async ({ browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await nabootsen(p);
  await p.goto('./');
  await p.getByRole('button', { name: 'Inloggen als Eva' }).click();
  await expect(p.locator('.sync-status')).toHaveText('Verbonden', SYNC);

  await nav(p, 'Meer');
  await p.getByRole('button', { name: /Persoonlijke instellingen/ }).click();
  await p.getByRole('button', { name: /^Meldingen:/ }).click();
  await p.getByRole('switch', { name: 'Meldingen' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Doorgaan' }).click();
  await expect(p.getByRole('dialog').getByText(/Meldingen staan aan op deze/)).toBeVisible(SYNC);
  await p.getByRole('dialog').getByRole('button', { name: 'Klaar' }).click();

  const eva = await alsEva();
  const voor = await eva.rpc('my_push_devices', { p_endpoint_hash: null });
  expect(voor.error).toBeNull();
  expect(voor.data).toHaveLength(1);
  // Nooit het endpoint of de sleutels terug (gate 9, tegenproef 2).
  expect(JSON.stringify(voor.data)).not.toMatch(/push\.apple\.com|p256dh|"auth"/);
  const prefs = await eva.from('account_preferences').select('prefs').maybeSingle();
  expect((prefs.data?.prefs as Record<string, unknown>)['meldingen.inhoud']).toBe('kort');

  await nav(p, 'Meer');
  await p.getByRole('button', { name: 'Uitloggen', exact: true }).click();
  await expect(p.getByRole('button', { name: 'Inloggen als Eva' })).toBeVisible(SYNC);
  expect((await proefStand(p)).opgezegd).toBe(1);
  const na = await eva.rpc('my_push_devices', { p_endpoint_hash: null });
  expect(na.data).toEqual([]);
  await ctx.close();
});
