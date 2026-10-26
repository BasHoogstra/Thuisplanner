// Cloudflare Pages Function: GET en POST /api/lanceringsmelding/bevestig (zie achterkant/lanceringsmelding.mjs).
import { bevestigen } from '../../../achterkant/lanceringsmelding.mjs';

export const onRequest = ({ request, env }) => bevestigen(request, env);
