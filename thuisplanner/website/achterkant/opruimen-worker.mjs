// Thuisplanner-website: de nachtelijke opruiming van de lanceringsmelding (Cloudflare Worker met een cron). NOG NIET ACTIEF.
// Pages Functions kennen geen cron; daarom deze kleine, aparte Worker met dezelfde D1-database (binding DB). Hij wist
// onbevestigde aanmeldingen ouder dan 7 dagen, ook als er niemand meer aanmeldt (zoals de privacyverklaring belooft).
// Geen routes en geen workers.dev-adres: van buiten is hij niet bereikbaar. Configuratie: opruimen-worker.wrangler.toml.
// Los van de app en van staging: alleen de D1-database van de website.
import { ruimOp } from './lanceringsmelding.mjs';

export default {
  async scheduled(controller, env, ctx) {
    if (!env.DB) throw new Error('Geen D1-binding DB');
    // Afwachten in plaats van waitUntil: een fout maakt de cron-uitvoering zichtbaar mislukt (Cron Events, Workers Logs).
    const gewist = await ruimOp(env.DB, new Date(controller.scheduledTime));
    console.log(JSON.stringify({ opruiming: "klaar", gewist }));
  },
  // Mocht er toch een adres aan hangen: niets te zien.
  async fetch() {
    return new Response('Niet gevonden', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
  },
};
