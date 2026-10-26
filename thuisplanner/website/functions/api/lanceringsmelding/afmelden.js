// Cloudflare Pages Function: GET en POST /api/lanceringsmelding/afmelden (zie achterkant/lanceringsmelding.mjs).
import { afmelden } from '../../../achterkant/lanceringsmelding.mjs';

export const onRequest = ({ request, env }) => afmelden(request, env);
