// VS Code vom Hinweis bis zum ersten Brain-Aufruf, gegen einen lokalen Server.
// Der Weg ohne GitHub-Sitzung: Der Sofort-Test antwortet 403
// sign_in_required, also Hinweis -> "Set up now" -> Anmeldung im Browser ->
// Schluessel -> Brain -> Projektdateien. extension.test.ts deckt den stillen Weg
// ab; diese Kette lief dort nie bis zum Ende.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';

vi.mock('vscode', () => import('./__fixtures__/fakeVscode'));
vi.mock('os', async (importOriginal) => {
  const orig = await importOriginal<typeof import('os')>();
  const pfad = await import('path');
  const homedir = () =>
    (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME ?? pfad.join(orig.tmpdir(), 'cachly-test-kein-heim');
  return { ...orig, homedir, default: { ...orig, homedir } };
});

const ERWEITERUNG = fileURLToPath(new URL('..', import.meta.url));
const PAKET = JSON.parse(fs.readFileSync(path.join(ERWEITERUNG, 'package.json'), 'utf8')) as object;
const SCHLUESSEL = 'cky_live_vscodee2e0000000000000000000';
const INSTANZ = '8e03addd-a2d9-406e-bcbb-d6d8c938a3d0';

interface Meldung { event: string; reason?: string; source?: string; editor?: string; instance_id?: string; auth?: string }
type Antwort = { status: number; body: unknown };
const WARTET: Antwort = { status: 200, body: { error: 'authorization_pending' } };
const FREIGEGEBEN: Antwort = { status: 200, body: { access_token: SCHLUESSEL, token_type: 'api_key' } };

let server: http.Server;
let basis = '';
let meldungen: Meldung[];
let tokenAntworten: Antwort[];
let geraetErreichbar: boolean;
let heim: string;
let projekt: string;

beforeEach(async () => {
  meldungen = [];
  tokenAntworten = [];
  geraetErreichbar = true;
  heim = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-e2e-heim-'));
  projekt = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-e2e-projekt-'));
  fs.mkdirSync(path.join(projekt, '.git'));
  (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME = heim;
  server = http.createServer((req, res) => {
    let rumpf = '';
    req.on('data', (t) => { rumpf += String(t); });
    req.on('end', () => {
      const auth = req.headers.authorization;
      const ende = (status: number, body: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      if (req.url === '/api/v1/telemetry/mcp') {
        meldungen.push({ ...(JSON.parse(rumpf) as Meldung), auth });
        return ende(200, { ok: true });
      }
      if (req.url === '/auth/instant-trial') return ende(403, { error: 'sign_in_required' });
      if (req.url === '/auth/device') {
        return geraetErreichbar
          ? ende(200, { device_code: 'dc-vs', user_code: 'ABCD-EFGH', verification_uri: 'https://cachly.dev/device', expires_in: 60, interval: 5 })
          : ende(500, { error: 'internal error' });
      }
      if (req.url === '/auth/device/token') {
        const a = tokenAntworten.shift() ?? WARTET;
        return ende(a.status, a.body);
      }
      if (auth !== `Bearer ${SCHLUESSEL}`) return ende(401, { error: 'unauthorized' });
      if (req.url === '/api/v1/instances/auto') return ende(200, { instance: { id: INSTANZ, status: 'running', name: 'cachly' } });
      if (req.url === `/api/v1/instances/${INSTANZ}`) return ende(200, { id: INSTANZ, tier: 'free', status: 'running' });
      return ende(404, {});
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
});

afterEach(async () => {
  vi.useRealTimers();
  delete (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME;
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  for (const p of [heim, projekt]) fs.rmSync(p, { recursive: true, force: true });
});

async function starte(antwort: (text: string, knoepfe: string[]) => string | undefined) {
  vi.resetModules();
  const fake = (await import('vscode')) as unknown as typeof import('./__fixtures__/fakeVscode');
  fake.zuruecksetzen();
  const ext = await import('./extension');
  fake.zustand.config['cachly.apiUrl'] = basis;
  // Der Trichter zaehlt nur mit Zustimmung; ohne sie geht nichts hinaus (telemetrie.test.ts).
  fake.zustand.config['cachly.telemetry.enabled'] = true;
  fake.zustand.ordner = [projekt];
  fake.zustand.antwort = antwort;
  const speicher = new Map<string, unknown>();
  const ablage = {
    get: (k: string, standard?: unknown) => (speicher.has(k) ? speicher.get(k) : standard),
    update: async (k: string, v: unknown) => { speicher.set(k, v); },
    keys: () => [...speicher.keys()],
  };
  ext.activate({
    subscriptions: [], extensionPath: ERWEITERUNG, extension: { packageJSON: PAKET }, globalState: ablage, workspaceState: ablage,
  } as never);
  return { fake, ext };
}

async function warteBis(bedingung: () => boolean, was: string): Promise<void> {
  const ende = Date.now() + 8000;
  while (!bedingung()) {
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${was}; gemeldet: ${namen().join(', ')}`);
    await vi.advanceTimersByTimeAsync(50);
    await new Promise((r) => setImmediate(r));
  }
}

const namen = () => meldungen.map((m) => m.event);
const nurEinrichten = (_t: string, k: string[]) => (k.includes('Set up now') ? 'Set up now' : undefined);

describe('VS Code: Einrichtung mit Anmeldung im Browser', () => {
  it('Hinweis -> Klick -> Freigabe -> Brain -> erster Aufruf; jede Stufe genau einmal', async () => {
    tokenAntworten = [WARTET, FREIGEGEBEN];
    const { fake, ext } = await starte(nurEinrichten);
    await warteBis(() => namen().includes('first_call_success'), 'erster Aufruf');

    const kette = ['vscode_setup_offered', 'vscode_setup_started', 'device_flow_started', 'device_flow_completed', 'vscode_setup_completed', 'first_call_success'];
    for (const e of kette) expect(namen().filter((n) => n === e), e).toHaveLength(1);
    expect(namen()).not.toContain('device_flow_failed');

    // Der Browser geht mit dem Code in der Adresse auf; niemand tippt ihn ab.
    expect(fake.zustand.geoeffnet).toContain('https://cachly.dev/device?code=ABCD-EFGH');
    // Uebergabe: Schluessel im Heimordner, Adresse und Kennung im Projekt.
    expect(fake.zustand.config['cachly.apiKey']).toBe(SCHLUESSEL);
    expect(fake.zustand.config['cachly.instanceId']).toBe(INSTANZ);
    const mcp = fs.readFileSync(path.join(projekt, '.mcp.json'), 'utf8');
    expect(mcp).toContain(INSTANZ);
    expect(mcp).not.toContain(SCHLUESSEL);
    expect(fs.readFileSync(path.join(heim, '.cachly', 'credentials.json'), 'utf8')).toContain(SCHLUESSEL);

    // Ab der Freigabe traegt jede Meldung das Konto, davor keine.
    const je = (e: string) => meldungen.find((m) => m.event === e);
    expect(je('device_flow_started')?.auth).toBeUndefined();
    for (const e of ['device_flow_completed', 'vscode_setup_completed', 'first_call_success']) {
      expect(je(e), e).toMatchObject({ auth: `Bearer ${SCHLUESSEL}`, source: 'vscode', editor: 'vscode' });
    }
    ext.deactivate();
  });

  it.each([
    ['access_denied', { status: 403, body: { error: 'access_denied' } }, /denied in the browser/],
    ['expired_token', { status: 400, body: { error: 'expired_token' } }, /expired before it was confirmed/],
    ['timeout', WARTET, /expired before it was confirmed/],
  ] as Array<[string, Antwort, RegExp]>)('%s: Grund gemeldet, eigener Satz, "Try again" gelingt', async (grund, antwort, satz) => {
    let versuche = 0;
    tokenAntworten = [antwort];
    const { fake, ext } = await starte((t, k) => {
      if (k.includes('Try again') && versuche++ === 0) { tokenAntworten = [FREIGEGEBEN]; return 'Try again'; }
      return nurEinrichten(t, k);
    });
    await warteBis(() => namen().includes('vscode_setup_completed'), 'zweiter Versuch gelingt');
    expect(meldungen.filter((m) => m.event === 'device_flow_failed').map((m) => m.reason)).toEqual([grund]);
    expect(namen().filter((n) => n === 'device_flow_started')).toHaveLength(2);
    expect(fake.zustand.meldungen.some((m) => m.art === 'warn' && satz.test(m.text))).toBe(true);
    ext.deactivate();
  });

  it('abgebrochen: als cancelled gemeldet, kein Schluessel gespeichert', async () => {
    const { fake, ext } = await starte(nurEinrichten);
    fake.zustand.fortschrittAbgebrochen = true;
    await warteBis(() => namen().includes('device_flow_failed'), 'Abbruch');
    expect(meldungen.find((m) => m.event === 'device_flow_failed')?.reason).toBe('cancelled');
    expect(fake.zustand.config['cachly.apiKey']).toBeUndefined();
    ext.deactivate();
  });

  it('Anmeldedienst nicht erreichbar: device_flow_unavailable statt Stille', async () => {
    geraetErreichbar = false;
    const { fake, ext } = await starte(nurEinrichten);
    await warteBis(() => fake.zustand.geoeffnet.includes('https://cachly.dev/setup-ai'), 'Ausweg im Browser');
    expect(meldungen.find((m) => m.event === 'device_flow_failed')?.reason).toBe('device_flow_unavailable');
    expect(namen()).not.toContain('device_flow_started');
    ext.deactivate();
  });
});
