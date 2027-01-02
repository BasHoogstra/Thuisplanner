// Releasecontrole sessiebehoud (draaiboek §7): bouwt twee of meer versies uit git met het verzonnen project en rolt ze in
// de browserproef na elkaar uit. Geen online project, geen echte sleutels.
//   npm run e2e:update -- <live versie> <nieuwe versie>
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORTEL = path.resolve(APP, '../..');
const versies = process.argv.slice(2);
if (versies.length < 2) { console.error('Gebruik: npm run e2e:update -- <live versie> <nieuwe versie>'); process.exit(2); }

const ref = readFileSync(path.join(APP, 'scripts/staging-build.ts'), 'utf8').match(/NEP_REF\s*=\s*'([a-z]+)'/)[1];
const deel = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const env = { ...process.env, KG_E2E_NEPPROJECT: '1', VITE_SUPABASE_URL: `https://${ref}.supabase.co`,
  VITE_SUPABASE_ANON_KEY: `${deel({ alg: 'HS256', typ: 'JWT' })}.${deel({ iss: 'supabase', role: 'anon', ref })}.handtekening-fictief` };
const node = (script, args, cwd, extra = {}) => execFileSync(process.execPath, [path.join(APP, 'node_modules', script), ...args], { cwd, env: { ...env, ...extra }, stdio: 'inherit' });

const tijdelijk = mkdtempSync(path.join(tmpdir(), 'update-proef-'));
const koppelingen = [];
try {
  const mappen = versies.map((v, i) => {
    const sha = execFileSync('git', ['rev-parse', '--verify', `${v}^{commit}`], { cwd: WORTEL, encoding: 'utf8' }).trim();
    const map = path.join(tijdelijk, `${i}-${sha.slice(0, 7)}`);
    execFileSync('git', ['-c', 'core.longpaths=true', 'clone', '-q', '--shared', '--no-checkout', WORTEL, map]);
    execFileSync('git', ['checkout', '-q', sha], { cwd: map });
    const app = path.join(map, 'thuisplanner/app'), koppeling = path.join(app, 'node_modules');
    symlinkSync(path.join(APP, 'node_modules'), koppeling, 'junction');
    koppelingen.push(koppeling);
    console.log(`Versie ${sha.slice(0, 7)} bouwen…`);
    node('vite/bin/vite.js', ['build', '--mode', 'beta', '--outDir', 'dist-beta', '--logLevel', 'error'], app);
    return path.join(app, 'dist-beta');
  });
  node('@playwright/test/cli.js', ['test', '-c', 'playwright.beta.config.ts', 'sessiebehoud', '-g', 'opeenvolgende', '--repeat-each=10'], APP, { KG_UPDATE_BUILDS: mappen.join(';') });
} finally {
  // Eerst de koppelingen zelf weg, zodat het opruimen nooit in de echte node_modules komt.
  for (const k of koppelingen) unlinkSync(k);
  rmSync(tijdelijk, { recursive: true, force: true });
}
