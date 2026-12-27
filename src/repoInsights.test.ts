// "Repo Insights" in der ganzen Erweiterung (lib/repoInsights.ts, repoInsightsAnsicht.ts), mit echtem Git-Repo und
// einem lokalen Server, der jede Anfrage mitschreibt. Bewiesen wird:
//   1. Beim ersten Start in einem Git-Projekt steht die Karte in unter 3 Sekunden da, ohne Schluessel und ohne Klick.
//   2. Einmal je Arbeitsbereich. Im Ruhemodus, ohne Vertrauen und abgeschaltet draengt sie sich nicht auf.
//   3. Bis zum Klick verlaesst kein Dateiname und kein Commit den Rechner. Danach gehen genau die gezeigten
//      Lektionen an den eingestellten Server, jede einmal.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { heimordner } from './__fixtures__/fakeOs';
import { ANSICHT, BEFEHL } from './repoInsightsAnsicht';

vi.mock('vscode', () => import('./__fixtures__/fakeVscode'));
vi.mock('os', async (original) => (await import('./__fixtures__/fakeOs')).fakeOs(await original()));

type Fake = typeof import('./__fixtures__/fakeVscode');
const ERWEITERUNG = fileURLToPath(new URL('..', import.meta.url));
const PAKET = JSON.parse(fs.readFileSync(path.join(ERWEITERUNG, 'package.json'), 'utf8')) as {
  contributes: { commands: Array<{ command: string }>; views: Record<string, Array<{ id: string; type?: string; when?: string }>> };
};
const SCHLUESSEL = 'cky_live_Qw8rTy2uIo5pAs7dFg4hJk1l';
const INSTANZ = '99999999-aaaa-bbbb-cccc-000000000162';
const DATEI = 'src/checkout/Zahlung.ts';
const BETREFF = 'fix(checkout): double refund';

let server: http.Server;
let anfragen: Array<{ url: string; rumpf: string }>;
let basis = '';
let heim: string;
let projekt: string;
/** Antwortet das Brain auf /learn? */
let brainDa = true;
/** Gibt der Server einen Schluessel ohne Anmeldung heraus? In Produktion nicht. */
let ohneAnmeldung = false;
let speicher: Map<string, unknown>;

const git = (...args: string[]) => execFileSync('git', [
  '-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args,
], { cwd: projekt, stdio: 'ignore' });

beforeEach(async () => {
  anfragen = [];
  brainDa = true;
  ohneAnmeldung = false;
  speicher = new Map();
  heim = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-insights-heim-'));
  projekt = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-insights-projekt-'));
  heimordner.enterWith(heim);
  git('init', '-q');
  fs.mkdirSync(path.join(projekt, 'src/checkout'), { recursive: true });
  for (const [n, betreff] of ['feat: checkout', BETREFF, 'fix(checkout): rounding'].entries()) {
    fs.writeFileSync(path.join(projekt, DATEI), `${n}\n`);
    git('add', '-A');
    git('commit', '-q', '-m', betreff);
  }
  server = http.createServer((req, res) => {
    let rumpf = '';
    req.on('data', (t) => { rumpf += String(t); });
    req.on('end', () => {
      const url = req.url ?? '';
      anfragen.push({ url, rumpf });
      const antwort: Record<string, unknown> = {
        ...(ohneAnmeldung ? { '/auth/instant-trial': { api_key: SCHLUESSEL, instance_id: INSTANZ, trial: true } } : {}),
        '/api/v1/instances/auto': { instance_id: INSTANZ, created: false },
        [`/api/v1/instances/${INSTANZ}`]: { id: INSTANZ, tier: 'free', status: 'running' },
        [`/api/v1/instances/${INSTANZ}/memory`]: { lesson_count: 0, top_lessons: [] },
        ...(brainDa ? { [`/api/v1/instances/${INSTANZ}/learn`]: { ok: true } } : {}),
      };
      res.writeHead(antwort[url] ? 200 : url.endsWith('/learn') ? 503 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(antwort[url] ?? {}));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
});

afterEach(async () => {
  vi.useRealTimers();
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  for (const p of [heim, projekt]) fs.rmSync(p, { recursive: true, force: true });
});

/**
 * Wartet in echter Zeit. Die Zeitgeber der Erweiterung stehen dabei, ausser `spule` ist gesetzt: Dann laufen sie
 * hoechstens so viele Millisekunden weiter.
 */
async function warteBis(bedingung: () => boolean, was: string, spule = 0): Promise<void> {
  const ende = Date.now() + 5000;
  for (let gespult = 0; !bedingung(); gespult += 20) {
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${was}; angefragt: ${anfragen.map((a) => a.url).join(', ')}`);
    if (gespult < spule) await vi.advanceTimersByTimeAsync(20);
    await new Promise((r) => setImmediate(r));
  }
}
const ruhe = async () => { for (let i = 0; i < 200; i++) await new Promise((r) => setImmediate(r)); };

async function starte(config: Record<string, unknown> = {}, vertraut = true) {
  vi.resetModules();
  const fake = (await import('vscode')) as unknown as Fake;
  fake.zuruecksetzen();
  const ext = await import('./extension');
  Object.assign(fake.zustand.config, { 'cachly.apiUrl': basis, ...config });
  fake.zustand.ordner = [projekt];
  fake.zustand.isTrusted = vertraut;
  const ablage = {
    get: (k: string, standard?: unknown) => (speicher.has(k) ? speicher.get(k) : standard),
    update: async (k: string, v: unknown) => { speicher.set(k, v); },
    keys: () => [...speicher.keys()],
  };
  const beginn = Date.now();
  ext.activate({
    subscriptions: [], extensionPath: ERWEITERUNG, extension: { packageJSON: PAKET }, globalState: ablage, workspaceState: ablage,
  } as never);
  const befehle = (id: string) => fake.zustand.ausgefuehrt.filter((b) => b.id === id).map((b) => b.args);
  return {
    fake, beginn, befehle,
    vorhanden: () => befehle('setContext').filter(([k]) => k === 'cachly.hasRepoInsights').at(-1)?.[1] === true,
    geoeffnet: () => befehle(`${ANSICHT}.focus`),
  };
}
const VERBUNDEN = { 'cachly.apiKey': SCHLUESSEL, 'cachly.instanceId': INSTANZ };
const gelernt = () => anfragen.filter((a) => a.url.endsWith('/learn')).map((a) => JSON.parse(a.rumpf) as Record<string, unknown>);
const verraten = () => anfragen.filter((a) => /Zahlung|double refund|rounding/.test(a.url + a.rumpf));

describe('Erster Start in einem Git-Projekt', () => {
  it('zeigt die Karte in unter 3 Sekunden, ohne Schluessel, ohne den Cursor zu holen, und sendet nichts davon', async () => {
    const { fake, beginn, vorhanden, geoeffnet } = await starte();
    await warteBis(() => geoeffnet().length > 0, 'die Karte oeffnet sich');
    expect(Date.now() - beginn).toBeLessThan(3000);
    expect(vorhanden()).toBe(true);
    expect(geoeffnet()).toEqual([[{ preserveFocus: true }]]);

    const { webview } = fake.webviewOeffnen(ANSICHT);
    expect(webview.html).toContain('1 recurring trouble spot found in your repo');
    expect(webview.html).toContain('Zahlung.ts');
    expect(webview.html.replace(/<[^>]+>/g, '')).toContain('Save to my free Brain');
    // Auch nach einer Minute, mit allem, was die Erweiterung beim Start sonst tut: kein Wort aus dem Repo.
    await vi.advanceTimersByTimeAsync(60_000);
    await ruhe();
    expect(anfragen.length).toBeGreaterThan(0);
    expect(verraten()).toEqual([]);
  });

  it('kommt je Arbeitsbereich nur einmal von selbst, auf Befehl jederzeit wieder', async () => {
    const erster = await starte();
    await warteBis(() => erster.geoeffnet().length > 0, 'erster Start');
    const zweiter = await starte();
    await ruhe();
    expect(zweiter.vorhanden()).toBe(false);
    expect(zweiter.geoeffnet()).toEqual([]);
    await zweiter.fake.zustand.befehle.get(BEFEHL)!();
    expect(zweiter.geoeffnet()).toEqual([[{ preserveFocus: false }]]);
    expect(zweiter.fake.webviewOeffnen(ANSICHT).webview.html).toContain('Zahlung.ts');
  });

  it('kommt nicht zusammen mit der Meldung zur Einrichtung; die folgt beim naechsten Start', async () => {
    const einrichten = (f: Fake) => f.zustand.meldungen.filter((m) => m.knoepfe.includes('Set up now'));
    const erster = await starte();
    await warteBis(() => erster.geoeffnet().length > 0, 'erster Start');
    await vi.advanceTimersByTimeAsync(10_000);
    await warteBis(() => anfragen.some((a) => a.url === '/auth/instant-trial'), 'die stille Einrichtung scheitert');
    await ruhe();
    expect(einrichten(erster.fake)).toEqual([]);
    const zweiter = await starte();
    await warteBis(() => einrichten(zweiter.fake).length > 0, 'Meldung beim zweiten Start', 10_000);
    expect(zweiter.geoeffnet()).toEqual([]);
  });

  it('im Ruhemodus liegt sie bereit, geht aber nicht von selbst auf', async () => {
    const { vorhanden, geoeffnet, fake } = await starte({ 'cachly.quietMode': true });
    await warteBis(vorhanden, 'Karte liegt bereit');
    await ruhe();
    expect(geoeffnet()).toEqual([]);
    expect(fake.webviewOeffnen(ANSICHT).webview.html).toContain('Zahlung.ts');
  });

  it('abgeschaltet passiert nichts, und der Arbeitsbereich gilt nicht als gesehen', async () => {
    const { vorhanden } = await starte({ 'cachly.repoInsights': false });
    await ruhe();
    expect(vorhanden()).toBe(false);
    expect([...speicher.keys()]).not.toContain('cachly.repoInsightsShown');
  });

  it('ohne Vertrauen liest sie nichts; nach dem Vertrauen kommt die Karte', async () => {
    const { fake, geoeffnet, vorhanden } = await starte({}, false);
    await ruhe();
    expect(vorhanden()).toBe(false);
    fake.vertrauenGewaehren();
    await warteBis(() => geoeffnet().length > 0, 'nach dem Vertrauen');
  });
});

describe('Klick auf Speichern', () => {
  it('verbunden: genau die gezeigten Lektionen, jede einmal, an den eingestellten Server', async () => {
    const { fake, geoeffnet } = await starte(VERBUNDEN);
    await warteBis(() => geoeffnet().length > 0, 'Karte');
    const { webview, klicke } = fake.webviewOeffnen(ANSICHT);
    expect(webview.html).toContain(`to ${new URL(basis).host}`);
    expect(gelernt()).toEqual([]);
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html.includes('Saved.'), 'gespeichert');
    expect(gelernt()).toHaveLength(1);
    expect(gelernt()[0]).toMatchObject({
      topic: 'trouble-spot:src-checkout-zahlung-ts', outcome: 'success', severity: 'minor', file_paths: [DATEI],
      what_worked: expect.stringContaining(BETREFF) as string,
    });
  });

  it('ohne Konto: erst liegt alles hier, nach der Anmeldung geht es sofort hinaus', async () => {
    const { fake, geoeffnet } = await starte();
    await warteBis(() => geoeffnet().length > 0, 'Karte');
    const { webview, klicke } = fake.webviewOeffnen(ANSICHT);
    ohneAnmeldung = true; // ab jetzt gelingt die Anmeldung
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html.includes('Kept on this computer'), 'wartet auf die Anmeldung');
    // Weniger als 5 Minuten gespult: Der Takt, der die Warteschlange sonst leert, ist es also nicht.
    await warteBis(() => gelernt().length > 0, 'gleich nach der Anmeldung', 60_000);
    await warteBis(() => webview.html.includes('Saved.'), 'Karte sagt es');
    expect(gelernt()).toHaveLength(1);
    expect(fake.zustand.config['cachly.apiKey']).toBe(SCHLUESSEL);
  });

  it('antwortet das Brain nicht, bleibt alles hier, und ein zweiter Klick verdoppelt nichts', async () => {
    brainDa = false;
    const { fake, geoeffnet } = await starte(VERBUNDEN);
    await warteBis(() => geoeffnet().length > 0, 'Karte');
    const { webview, klicke } = fake.webviewOeffnen(ANSICHT);
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html.includes('Try again'), 'wartet');
    expect(webview.html).not.toContain('Saved.');
    // Noch ein Versuch, noch keine Antwort: Die Karte wird neu gezeichnet, sonst bliebe der Knopf gesperrt.
    const vorher = webview.html;
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html !== vorher, 'Knopf wieder frei');
    expect(webview.html).toContain('Try again');
    brainDa = true;
    anfragen.length = 0;
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html.includes('Saved.'), 'gespeichert');
    expect(gelernt()).toHaveLength(1);
  });

  it('mit unbrauchbarer Server-Adresse geht nichts hinaus, und die Meldung sagt, warum', async () => {
    const { fake, geoeffnet } = await starte({ ...VERBUNDEN, 'cachly.apiUrl': 'brain.example.com' });
    await warteBis(() => geoeffnet().length > 0, 'Karte');
    const { webview, klicke } = fake.webviewOeffnen(ANSICHT);
    fake.zustand.meldungen.length = 0; // beim Start kam schon eine; hier zaehlt die Antwort auf den Klick
    klicke({ cmd: 'verankern' });
    await warteBis(() => webview.html.includes('Kept on this computer'), 'wartet');
    expect(fake.zustand.meldungen.map((m) => m.art)).toEqual(['warn']);
    await ruhe();
    expect(anfragen).toEqual([]);
  });

  it('eine Zeile oeffnet ihre Datei, "Not now" raeumt die Karte weg', async () => {
    const { fake, geoeffnet, vorhanden } = await starte();
    await warteBis(() => geoeffnet().length > 0, 'Karte');
    const { klicke } = fake.webviewOeffnen(ANSICHT);
    klicke({ cmd: 'oeffne', index: 0 });
    await warteBis(() => fake.zustand.aktiveDatei === path.join(projekt, DATEI), 'Datei offen');
    klicke({ cmd: 'schliessen' });
    expect(vorhanden()).toBe(false);
  });
});

it('package.json bietet die Ansicht nur an, wenn es eine Karte gibt und dem Ordner vertraut wird', () => {
  const [erste] = PAKET.contributes.views['cachly-brain']!;
  expect(erste).toMatchObject({ id: ANSICHT, type: 'webview', when: 'isWorkspaceTrusted && cachly.hasRepoInsights' });
  expect(PAKET.contributes.commands.map((c) => c.command)).toContain(BEFEHL);
});
