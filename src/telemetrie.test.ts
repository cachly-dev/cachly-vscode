// Nutzungsereignisse nur mit Zustimmung (26.12.2026, lib/telemetrie.ts).
//
// Die ganze Erweiterung laeuft gegen einen lokalen Server, der mitzaehlt, was wirklich ankommt: Einrichtung ohne
// Klick, Projektdateien, erster Aufruf, Brain-Ansicht, danach zwei Minuten Leerlauf. Mit Zustimmung sind das sechs
// Ereignisse (Gegenprobe), ohne sie genau null. Die Netzsperre (setupFiles) deckt jeden Weg daran vorbei auf.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { TELEMETRIE_EINSTELLUNG, telemetrieErlaubt } from './lib/telemetrie';

vi.mock('os', async (importOriginal) => {
  const orig = await importOriginal<typeof import('os')>();
  const pfad = await import('path');
  const homedir = () =>
    (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME ?? pfad.join(orig.tmpdir(), 'cachly-test-kein-heim');
  return { ...orig, homedir, default: { ...orig, homedir } };
});

type Fake = typeof import('./__fixtures__/fakeVscode');
const ERWEITERUNG = fileURLToPath(new URL('..', import.meta.url));
const PAKET = JSON.parse(fs.readFileSync(path.join(ERWEITERUNG, 'package.json'), 'utf8')) as {
  contributes: { configuration: { properties: Record<string, { default?: unknown; scope?: string; tags?: string[] }> } };
};
const SCHALTER = `cachly.${TELEMETRIE_EINSTELLUNG}`;
const SCHLUESSEL = 'cky_trial_Zk3x9QpL7mNb2VcRt5YwHd8F';
const INSTANZ = '99999999-aaaa-bbbb-cccc-000000000161';
const ALLE = ['first_call_success', 'vscode_address_prompt_shown', 'vscode_brain_panel_opened', 'vscode_mcp_angebunden', 'vscode_setup_completed', 'vscode_trial_started'];

let server: http.Server;
let basis = '';
let heim: string;
let projekt: string;
let pfade: string[];
let ereignisse: Array<Record<string, unknown>>;
/** Wenn gesetzt, laesst der Server Nutzungsereignisse unbeantwortet haengen. */
let haengt = false;
/** So viele Nutzungsereignisse haengen gerade offen am Server. */
let offen = 0;

beforeEach(async () => {
  pfade = [];
  ereignisse = [];
  haengt = false;
  offen = 0;
  heim = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-telemetrie-heim-'));
  projekt = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-telemetrie-projekt-'));
  fs.mkdirSync(path.join(projekt, '.git'));
  (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME = heim;
  server = http.createServer((req, res) => {
    let rumpf = '';
    req.on('data', (t) => { rumpf += String(t); });
    req.on('end', () => {
      pfade.push(req.url ?? '');
      if (req.url?.includes('telemetry')) {
        ereignisse.push(JSON.parse(rumpf) as Record<string, unknown>);
        if (haengt) { offen++; res.on('close', () => { offen--; }); return; }
      }
      const antwort: Record<string, unknown> = {
        '/auth/instant-trial': { api_key: SCHLUESSEL, instance_id: INSTANZ, trial: true, trial_ends_at: new Date(Date.now() + 14 * 864e5).toISOString() },
        [`/api/v1/instances/${INSTANZ}`]: { id: INSTANZ, tier: 'free', status: 'running' },
        [`/api/v1/instances/${INSTANZ}/memory`]: { lesson_count: 2, total_recall_count: 1, top_lessons: [{ topic: 'deploy:regel', outcome: 'success', severity: 'major', what_worked: 'erst migrieren', recall_count: 1 }] },
        '/api/v1/telemetry/mcp': { ok: true },
      };
      const inhalt = antwort[req.url ?? ''];
      res.writeHead(inhalt ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(inhalt ?? {}));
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

const namen = () => ereignisse.map((e) => String(e.event));

/** Zwei Minuten Leerlauf: vorspulen und jedes Mal warten, bis beim Server 100 ms lang (echte Zeit) nichts mehr ankommt. */
async function leerlauf(): Promise<void> {
  for (let runde = 0; runde < 4; runde++) {
    await vi.advanceTimersByTimeAsync(30_000);
    for (let stand = -1, seit = Date.now(); Date.now() - seit < 100;) {
      if (pfade.length !== stand) { stand = pfade.length; seit = Date.now(); }
      await new Promise((r) => setImmediate(r));
    }
  }
}

async function warteBis(bedingung: () => boolean, was: string, ms = 8000): Promise<void> {
  const ende = Date.now() + ms;
  while (!bedingung()) {
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${was}; angekommen: ${pfade.join(', ')}`);
    await vi.advanceTimersByTimeAsync(50);
    await new Promise((r) => setImmediate(r));
  }
}

/** Startet die Erweiterung in einem frischen Projekt, wartet auf die fertige Einrichtung und oeffnet die Brain-Ansicht. */
async function starte(stelleEin: (fake: Fake) => void) {
  // Jeder Test bekommt eine eigene Attrappe: Die Erweiterung aus dem vorigen Test arbeitet noch nach und wuerde
  // sonst mit der Zustimmung und dem Server dieses Tests melden.
  vi.resetModules();
  vi.doMock('vscode', () => import('./__fixtures__/fakeVscode'));
  const fake = (await import('vscode')) as unknown as Fake;
  const ext = await import('./extension');
  fake.zustand.config['cachly.apiUrl'] = basis;
  fake.zustand.ordner = [projekt];
  stelleEin(fake);
  const speicher = new Map<string, unknown>();
  const ablage = {
    get: (k: string, standard?: unknown) => (speicher.has(k) ? speicher.get(k) : standard),
    update: async (k: string, v: unknown) => { speicher.set(k, v); },
    keys: () => [...speicher.keys()],
  };
  ext.activate({
    subscriptions: [], extensionPath: ERWEITERUNG, extension: { packageJSON: PAKET }, globalState: ablage, workspaceState: ablage,
  } as never);
  await warteBis(() => fake.zustand.meldungen.some((m) => /Test Brain ready/.test(m.text)), 'Einrichtung fertig');
  const oeffneBrain = () => fake.commands.executeCommand('cachly.showBrainHealth');
  return { fake, ext, oeffneBrain, speicher };
}

describe('ohne Zustimmung geht kein einziges Nutzungsereignis hinaus', () => {
  it.each([
    ['frisch installiert, nichts eingestellt', () => undefined],
    ['ausdruecklich aus', (f: Fake) => { f.zustand.config[SCHALTER] = false; }],
    ['zugestimmt, aber die Telemetrie des Editors ist aus', (f: Fake) => { f.zustand.config[SCHALTER] = true; f.zustand.telemetrieEditor = false; }],
    ['beides aus', (f: Fake) => { f.zustand.config[SCHALTER] = false; f.zustand.telemetrieEditor = false; }],
    ['nur das Projekt stimmt zu (.vscode/settings.json)', (f: Fake) => { f.zustand.arbeitsbereichConfig[SCHALTER] = true; }],
  ] as Array<[string, (f: Fake) => void]>)('%s: 0 Anfragen, die Einrichtung klappt', async (_fall, stelleEin) => {
    const { fake, ext, oeffneBrain, speicher } = await starte(stelleEin);
    await oeffneBrain();
    await leerlauf();

    expect(pfade.filter((p) => p.includes('telemetry'))).toEqual([]);
    // Der Ablauf ist wirklich gelaufen: Konto, Projektdateien, Brain-Ansicht.
    expect(pfade).toContain('/auth/instant-trial');
    expect(pfade).toContain(`/api/v1/instances/${INSTANZ}/memory`);
    expect(fake.zustand.config['cachly.apiKey']).toBe(SCHLUESSEL);
    expect(fs.existsSync(path.join(projekt, '.mcp.json'))).toBe(true);
    // Was nie gesendet wurde, gilt auch nicht als gemeldet.
    expect(speicher.get('ersterAufrufGemeldet')).toBeUndefined();
    ext.deactivate();
  });
});

describe('mit Zustimmung', () => {
  const beides = (f: Fake) => { f.zustand.config[SCHALTER] = true; };

  it('Gegenprobe: derselbe Ablauf meldet jedes Ereignis einmal, ohne Pfade und ohne Schluessel im Rumpf', async () => {
    const { ext, oeffneBrain } = await starte(beides);
    await oeffneBrain();
    await warteBis(() => namen().length >= ALLE.length, 'alle Ereignisse');
    await leerlauf();

    expect(namen().sort()).toEqual(ALLE);
    for (const e of ereignisse) {
      expect(Object.keys(e).filter((k) => !['event', 'version', 'editor', 'editor_version', 'source', 'instance_id', 'reason'].includes(k))).toEqual([]);
    }
    expect(JSON.stringify(ereignisse)).not.toContain(projekt);
    expect(JSON.stringify(ereignisse)).not.toContain(SCHLUESSEL);
    ext.deactivate();
  });

  it('im Editor abgeschaltet: ab sofort nichts mehr; wieder an: es geht weiter', async () => {
    const { fake, ext, oeffneBrain } = await starte(beides);
    await leerlauf();
    const vorher = namen().length;
    expect(vorher).toBeGreaterThan(0);

    fake.editorTelemetrie(false);
    await oeffneBrain();
    await leerlauf();
    expect(namen()).toHaveLength(vorher);

    fake.editorTelemetrie(true);
    await oeffneBrain();
    await warteBis(() => namen().includes('vscode_brain_panel_opened'), 'Ereignis nach dem Einschalten');
    ext.deactivate();
  });

  it('Zustimmung zurueckgenommen: ab sofort nichts mehr', async () => {
    const { fake, ext, oeffneBrain } = await starte(beides);
    await leerlauf();
    const vorher = namen().length;

    fake.zustand.config[SCHALTER] = false;
    await oeffneBrain();
    await leerlauf();
    expect(namen()).toHaveLength(vorher);
    ext.deactivate();
  });

  it('beim Abschalten bricht ab, was gerade unterwegs ist', async () => {
    const { fake, ext, oeffneBrain } = await starte(beides);
    await leerlauf();
    haengt = true;
    await oeffneBrain();
    await warteBis(() => namen().includes('vscode_brain_panel_opened'), 'Ereignis unterwegs');
    expect(offen).toBeGreaterThan(0);

    fake.editorTelemetrie(false);
    // Weit unter den 8 s, nach denen die Anfrage ohnehin aufgaebe.
    await warteBis(() => offen === 0, 'alle Verbindungen abgebrochen', 3000);
    ext.deactivate();
  });
});

describe('Regeln', () => {
  it('beide Schalter muessen an sein, eine fehlende Auskunft heisst nein', () => {
    expect(telemetrieErlaubt(true, { globalValue: true })).toBe(true);
    for (const editor of [true, false, undefined]) {
      for (const eigene of [undefined, {}, { globalValue: undefined }, { globalValue: false }, { globalValue: 'true' }, { globalValue: 1 }]) {
        expect(telemetrieErlaubt(editor, eigene)).toBe(false);
      }
    }
    for (const editor of [false, undefined]) expect(telemetrieErlaubt(editor, { globalValue: true })).toBe(false);
  });

  it('package.json: ab Werk aus, nur in den Nutzereinstellungen, als Telemetrie auffindbar', () => {
    const e = PAKET.contributes.configuration.properties[SCHALTER];
    expect(e).toMatchObject({ default: false, scope: 'application' });
    expect(e.tags).toContain('telemetry');
  });

  it('gesendet wird an genau einer Stelle, und die fragt zuerst', () => {
    const quellen = (ordner: string): string[] => fs.readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (e.name === '__fixtures__' ? [] : quellen(path.join(ordner, e.name)))
        : e.name.endsWith('.ts') && !e.name.endsWith('.test.ts') ? [path.join(ordner, e.name)] : []);
    const treffer = quellen(path.join(ERWEITERUNG, 'src')).flatMap((datei) =>
      fs.readFileSync(datei, 'utf8').split('\n').filter((z) => z.includes('/telemetry/') && !/^\s*(\/\/|\*|\/\*)/.test(z)).map(() => path.basename(datei)));
    expect(treffer).toEqual(['extension.ts']);
    expect(fs.readFileSync(path.join(ERWEITERUNG, 'src', 'extension.ts'), 'utf8'))
      .toMatch(/function trackVSCodeEvent\([^{]*\{[^{]*\}[^{]*\{\r?\n {2}if \(!telemetrieAn\(\)\) return Promise\.resolve\(false\);/);
  });
});
