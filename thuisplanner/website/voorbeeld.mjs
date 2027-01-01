#!/usr/bin/env node
// Thuisplanner-website lokaal bekijken: een kleine server voor dist/ die zich gedraagt als Cloudflare Pages.
// - "/privacy" geeft privacy.html, "/" geeft index.html;
// - een onbekend pad geeft 404.html met status 404;
// - de headers uit dist/_headers (blok "/*" en per pad) gaan mee;
// - een deelverzoek (Range, nodig voor video in Safari) krijgt 206 met Content-Range.
//   node voorbeeld.mjs [poort]   (standaard 5184, alleen op 127.0.0.1)
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const SOORT = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml', '.woff2': 'font/woff2', '.js': 'text/javascript; charset=utf-8', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

/** Leest een _headers-bestand: { '/*': { naam: waarde }, '/stijl.css': {...} }. "! Naam" (Cloudflare: header van een
 *  eerdere regel weghalen) wordt { naam: null }. */
export function leesHeaders(tekst) {
  const uit = {};
  let pad = null;
  for (const regel of tekst.split(/\r?\n/)) {
    if (!regel.trim()) continue;
    if (!regel.startsWith(' ')) { pad = regel.trim(); uit[pad] = uit[pad] ?? {}; continue; }
    const r = regel.trim();
    if (r.startsWith('!')) { uit[pad][r.slice(1).trim()] = null; continue; }
    const i = r.indexOf(':');
    uit[pad][r.slice(0, i).trim()] = r.slice(i + 1).trim();
  }
  return uit;
}

/** De headers voor een pad, zoals Cloudflare Pages ze samenvoegt (alleen de vormen die deze site gebruikt). */
export function headersVoor(kop, rel) {
  const passend = Object.keys(kop).filter(p => p === rel || (p.endsWith('*') && rel.startsWith(p.slice(0, -1)))
    || (p.includes('.*.') && new RegExp('^' + p.replace(/\./g, '\\.').replace('\\.*\\.', '\\.[^/]+\\.') + '$').test(rel)));
  const uit = {};
  for (const p of passend) for (const [k, v] of Object.entries(kop[p])) { if (v === null) delete uit[k]; else uit[k] = v; }
  return uit;
}

/** Stuurt een Fetch-Response terug via de Node-server. */
async function schrijf(res, antwoord) {
  const headers = {};
  antwoord.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(antwoord.status, headers);
  res.end(Buffer.from(await antwoord.arrayBuffer()));
}

/** @param {{ api?: (request: Request) => Promise<Response | null> }} [opties] api: alleen voor de lokale proef van de
 *  lanceringsmelding (testhulp/melding-proefserver.mjs); handelt /api/ en /__proef/ af zoals Pages Functions. */
export function startVoorbeeld(poort = 5184, map = path.join(HIER, 'dist'), { api } = {}) {
  const kop = leesHeaders(readFileSync(path.join(map, '_headers'), 'utf8'));
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    if (api && /^\/(api|__proef)\//.test(url.pathname)) {
      const delen = [];
      for await (const d of req) delen.push(d);
      const request = new Request(`http://${req.headers.host}${req.url}`, {
        method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(delen),
      });
      const antwoord = await api(request);
      if (antwoord) return schrijf(res, antwoord);
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel.includes('..') || rel.startsWith('/_')) rel = '/__geen__';
    let bestand = path.join(map, rel === '/' ? 'index.html' : rel.slice(1));
    if (!existsSync(bestand) && existsSync(bestand + '.html')) bestand += '.html';
    let status = 200;
    if (!existsSync(bestand) || statSync(bestand).isDirectory()) { bestand = path.join(map, '404.html'); status = 404; }
    const headers = { 'Content-Type': SOORT[path.extname(bestand)] ?? 'application/octet-stream', ...headersVoor(kop, rel) };
    const inhoud = readFileSync(bestand);
    const deel = status === 200 && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (deel && Number(deel[1]) < inhoud.length) {
      const van = Number(deel[1]), tot = Math.min(deel[2] ? Number(deel[2]) : Infinity, inhoud.length - 1);
      res.writeHead(206, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${van}-${tot}/${inhoud.length}`, 'Content-Length': tot - van + 1 });
      res.end(req.method === 'HEAD' ? undefined : inhoud.subarray(van, tot + 1));
      return;
    }
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : inhoud);
  });
  return new Promise(ok => server.listen(poort, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const poort = Number(process.argv[2] ?? 5184);
  await startVoorbeeld(poort);
  console.log(`Website (voorbeeld) op http://127.0.0.1:${poort}/ (Ctrl+C om te stoppen)`);
}
