// Cloudflare Pages Function: POST /api/lanceringsmelding. Alle logica staat in achterkant/lanceringsmelding.mjs.
// Doet niets (503) zolang LANCERINGSMELDING_AAN niet 'ja' is en D1, Turnstile en Lettermint niet zijn ingesteld.
import { aanmelden } from '../../../achterkant/lanceringsmelding.mjs';

export const onRequest = ({ request, env }) => aanmelden(request, env);
