/* Gedeelde testhulp: opent het bord in de nagebootste claude.ai-omgeving. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { maakFixture } from "./fixture.mjs";

const map = path.dirname(fileURLToPath(import.meta.url));
const PAGINA = readFileSync(path.join(map, "..", "regiebord.html"), "utf8");
const MOCK = readFileSync(path.join(map, "mock-claude.js"), "utf8");
/* Zoals de Artifact-omgeving de pagina publiceert: een vaste kop met een kleine reset, daarna de pagina in <body>. */
const DOCUMENT = `<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{color-scheme:light;box-sizing:border-box}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>${PAGINA}</body></html>`;
const ADRES = "https://regiebord.test/";

/** Opent het bord met een (fictieve of eigen) gegevensset; externe verzoeken (lettertypen) worden geblokkeerd. */
export async function openBord(page, { fixture = maakFixture(), opties = {}, hash = "" } = {}) {
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(ADRES)) return route.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: DOCUMENT });
    return route.abort();
  });
  await page.addInitScript(([f, o]) => { window.__REGIE_FIXTURE = f; window.__REGIE_OPTIES = o; }, [fixture, opties]);
  await page.addInitScript(MOCK);
  const fouten = [];
  page.on("pageerror", (e) => fouten.push(e.message));
  await page.goto(ADRES + hash);
  return fouten;
}
