// Das Brain wird sichtbar, ohne zu stoeren (0.14.8). Die ganze Erweiterung laeuft gegen einen lokalen Server. Bewiesen wird:
//   1. Statusleiste: nur Gezaehltes, und ein Klick oeffnet das Panel sofort, auch wenn der Server noch schweigt.
//   2. Genau ein Hinweis je Installation fuehrt mit einem Knopf ins Panel: bei der ersten Einrichtung oder beim ersten
//      Treffer. Nie im Ruhemodus, nie in einem zweiten Fenster, nie zur Karte, zur Begruessung oder zur Einrichtung dazu.
//   3. Holt der KI-Agent etwas zurueck, steht das einmal in der Statusleiste.
//   4. Lektionen tragen beim Speichern ihr Projekt, und zu einer Datei stehen Lektionen anderer Projekte nur gezaehlt da.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { heimordner } from './__fixtures__/fakeOs';
import { PANEL_KNOPF } from './lib/panelHinweis';
import { ermittleProjektIdentitaet } from './lib/projektId';

vi.mock('os', async (original) => (await import('./__fixtures__/fakeOs')).fakeOs(await original()));

type Fake = typeof import('./__fixtures__/fakeVscode');
type Lektion = Record<string, unknown> & { topic: string; recall_count?: number };
const ERWEITERUNG = fileURLToPath(new URL('..', import.meta.url));
const PAKET = JSON.parse(fs.readFileSync(path.join(ERWEITERUNG, 'package.json'), 'utf8')) as object;
const KONTO = 'cky_live_Qw8rTy2uIo5pAs7dFg4hJk1l';
const TEST_KEY = 'cky_trial_Zk3x9QpL7mNb2VcRt5YwHd8F';
const INSTANZ = '99999999-aaaa-bbbb-cccc-000000000181';
const FAMBANDE = { id: 'p_00000000000000fa', name: 'fambande' };
const ZWANZIG_MINUTEN = 20 * 60_000;

let server: http.Server;
let basis = '';
let heim: string;
let projekt: string;
let speicherordner: string;
let anfragen: Array<{ weg: string; rumpf: Record<string, unknown>; kopf: http.IncomingHttpHeaders }>;
/** Der Bestand des Brains. `abrufe`: Abrufe in diesem Monat. */
let brain: { lektionen: Lektion[]; abrufe: number; grenze: number };
let warnungen: Record<string, unknown>;
/** Gibt der Server einen Test-Schluessel ohne Anmeldung heraus? */
let ohneAnmeldung: boolean;
/** Nimmt das Brain Lektionen an? */
let brainDa: boolean;
/** Haelt jede Antwort auf GET /memory zurueck, bis der Test sie freigibt. */
let gehalten: Promise<void> | undefined;
/** Wann beim Server zuletzt etwas ankam oder hinausging (echte Zeit). */
let zuletzt = 0;

/** Ein Git-Projekt mit Remote. Ohne Commits gibt es keine Karte "Repo Insights". */
function neuesProjekt(name: string): string {
  const wurzel = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-sichtbar-')), name);
  fs.mkdirSync(path.join(wurzel, '.git'), { recursive: true });
  fs.writeFileSync(path.join(wurzel, '.git', 'config'), `[remote "origin"]\n\turl = https://github.com/acme/${name}.git\n`);
  fs.mkdirSync(path.join(wurzel, 'src'));
  for (const d of ['billing.ts', 'deploy.ts']) fs.writeFileSync(path.join(wurzel, 'src', d), '');
  return wurzel;
}
/** Macht aus dem Projekt eines mit echtem Verlauf und einer Fehlerstelle. Dann geht beim ersten Start die Karte auf. */
function mitFehlerstelle(): void {
  fs.rmSync(path.join(projekt, '.git'), { recursive: true });
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: projekt, stdio: 'ignore' });
  git('init', '-q');
  for (const betreff of ['fix: one', 'fix: two']) {
    fs.appendFileSync(path.join(projekt, 'src/billing.ts'), 'x\n');
    git('add', '-A');
    git('commit', '-q', '-m', betreff);
  }
}
const kennung = (wurzel: string) => { const { id, name } = ermittleProjektIdentitaet(wurzel)!; return { id, name }; };

beforeEach(async () => {
  anfragen = [];
  brain = { lektionen: [], abrufe: 0, grenze: 500 };
  warnungen = { risk_level: 'low', warnings: [] };
  ohneAnmeldung = false;
  brainDa = true;
  gehalten = undefined;
  heim = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-sichtbar-heim-'));
  speicherordner = path.join(heim, 'globalStorage', 'cachly-dev.cachly-brain');
  projekt = neuesProjekt('cachly');
  heimordner.enterWith(heim);
  server = http.createServer((req, res) => {
    zuletzt = performance.now();
    res.on('close', () => { zuletzt = performance.now(); });
    let roh = '';
    req.on('data', (t) => { roh += String(t); });
    req.on('end', async () => {
      const url = (req.url ?? '').replace(`/api/v1/instances/${INSTANZ}`, '');
      anfragen.push({ weg: `${req.method} ${url}`, rumpf: JSON.parse(roh || '{}') as Record<string, unknown>, kopf: req.headers });
      if (url === '/memory') await gehalten;
      const antwort: Record<string, unknown> = {
        'POST /auth/instant-trial': ohneAnmeldung && { api_key: TEST_KEY, instance_id: INSTANZ, trial: true },
        'POST /api/v1/instances/auto': { instance_id: INSTANZ, created: false },
        'GET ': { id: INSTANZ, tier: 'free', status: 'running' },
        'GET /memory': { lesson_count: brain.lektionen.length, total_recall_count: brain.abrufe, recall_limit: brain.grenze, top_lessons: brain.lektionen },
        'POST /recall': { top_lessons: brain.lektionen },
        'POST /briefing': warnungen,
        'POST /learn': brainDa && { ok: true },
      };
      const inhalt = antwort[`${req.method} ${url}`];
      res.writeHead(inhalt ? 200 : url === '/learn' ? 503 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(inhalt || {}));
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  basis = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
});

afterEach(async () => {
  vi.useRealTimers();
  server.closeAllConnections();
  await new Promise<void>((r) => server.close(() => r()));
  for (const p of [heim, path.dirname(projekt)]) fs.rmSync(p, { recursive: true, force: true });
});

/** Wartet in echter Zeit. Die Uhr der Erweiterung steht dabei, ausser mit 'laeuft': Dann gehen auch ihre Zeitgeber weiter. */
async function warteBis(bedingung: () => boolean, was: string, uhr: 'steht' | 'laeuft' = 'steht'): Promise<void> {
  const ende = performance.now() + 10_000;
  while (!bedingung()) {
    if (performance.now() > ende) throw new Error(`Zeit abgelaufen: ${was}; angefragt: ${anfragen.map((a) => a.weg).join(', ')}`);
    if (uhr === 'laeuft') await vi.advanceTimersByTimeAsync(20);
    await new Promise((r) => setImmediate(r));
  }
}
/** Wartet, bis beim Server 50 ms lang (echte Zeit) nichts mehr ankam und nichts mehr hinausging. */
async function ruhe(): Promise<void> {
  for (const seit = performance.now(); performance.now() - Math.max(seit, zuletzt) < 50;) await new Promise((r) => setImmediate(r));
}

const VERBUNDEN = { 'cachly.apiKey': KONTO, 'cachly.instanceId': INSTANZ };

/**
 * Ein Editorfenster. `speicher` ist seine Kopie von globalState: Ein Neustart bekommt dieselbe, ein zweites Fenster eine
 * eigene. Der Speicherordner der Erweiterung ist fuer alle derselbe, wie in VS Code.
 */
async function fenster({ config = VERBUNDEN as Record<string, unknown>, ordner = [projekt], speicher = new Map<string, unknown>(), antwort }: {
  config?: Record<string, unknown>; ordner?: string[]; speicher?: Map<string, unknown>; antwort?: (knoepfe: string[]) => string | undefined;
} = {}) {
  vi.resetModules();
  vi.doMock('vscode', () => import('./__fixtures__/fakeVscode'));
  const fake = (await import('vscode')) as unknown as Fake;
  const ext = await import('./extension');
  Object.assign(fake.zustand.config, { 'cachly.apiUrl': basis, ...config });
  fake.zustand.ordner = ordner;
  if (antwort) fake.zustand.antwort = (_text, knoepfe) => antwort(knoepfe);
  const ablage = (m: Map<string, unknown>) => ({
    get: (k: string, standard?: unknown) => (m.has(k) ? m.get(k) : standard),
    update: async (k: string, v: unknown) => { m.set(k, v); },
    keys: () => [...m.keys()],
  });
  ext.activate({
    subscriptions: [], extensionPath: ERWEITERUNG, extension: { packageJSON: PAKET },
    globalState: ablage(speicher), workspaceState: ablage(new Map()), globalStorageUri: fake.Uri.file(speicherordner),
  } as never);
  const { zustand } = fake;
  const leiste = () => zustand.statusEintraege[0]!;
  const f = {
    fake, ext, zustand, speicher, leiste,
    hilfe: () => (leiste().tooltip as unknown as { value: string }).value,
    /** Meldungen mit dem Knopf ins Panel. */
    hinweise: () => zustand.meldungen.filter((m) => m.knoepfe.includes(PANEL_KNOPF)),
    quittungen: () => zustand.statusMeldungen.filter((t) => t.includes('brought back')),
    texte: () => zustand.meldungen.map((m) => m.text),
    karteOffen: () => zustand.ausgefuehrt.some((b) => b.id === 'cachly.repoInsightsView.focus'),
    /** Der Hinweis steht da, und zwar einmal. */
    async hinweisDa() { await warteBis(() => f.hinweise().length > 0, 'Hinweis'); await ruhe(); expect(f.hinweise()).toHaveLength(1); },
    /** Der naechste Takt der Statusleiste. */
    async frischeAuf() { await fake.commands.executeCommand('cachly.refreshBrain'); await ruhe(); },
    /** Der erste Blick aufs Brain ist gemacht, und was beim Start dazugehoert, ist gesagt. */
    async bereit() { await warteBis(() => /Brain: /.test(leiste().text), 'Statusleiste'); await ruhe(); },
  };
  return f;
}

const lektion = (topic: string, recall_count = 0, mehr: object = {}): Lektion =>
  ({ topic, recall_count, outcome: 'success', severity: 'major', what_worked: `so geht ${topic}`, ts: '2026-12-01T10:00:00Z', ...mehr });

describe('Statusleiste', () => {
  it('zeigt Lektionen und Abrufe, erklaert sie in einer Zeile und nennt das Projekt, wenn etwas ausgeblendet ist', async () => {
    brain = { lektionen: [lektion('docker:layer-cache', 2), lektion('ci:runner', 1, { projekt: FAMBANDE })], abrufe: 12, grenze: 500 };
    const f = await fenster();
    await f.bereit();
    expect(f.leiste().text).toBe('$(brain) Brain: 2 lessons · 12/500 recalls');
    expect(f.leiste().command).toBe('cachly.showBrainHealth');
    expect(f.hilfe()).toBe([
      'Your Brain holds **2 lessons** and was asked **12 of 500 times** this month.',
      'For **cachly**: 1 of other projects kept out \\(fambande 1\\).',
      '_Click to open the Brain panel._',
    ].join('\n\n'));
  });

  it('noch kein Abruf: "0/500 recalls" steht nirgends', async () => {
    brain.lektionen = [lektion('docker:layer-cache')];
    const f = await fenster();
    await f.bereit();
    expect(f.leiste().text).toBe('$(brain) Brain: 1 lesson');
    expect(f.hilfe()).not.toMatch(/\b0\b/);
  });

  it('eine kaputte Lektion im Brain wirft die Leiste nicht auf "setup needed"', async () => {
    brain.lektionen = [null as never, { recall_count: 3 } as never, lektion('docker:layer-cache', 1)];
    const f = await fenster();
    await f.bereit();
    expect(f.leiste().text).toContain('Brain: 3 lessons');
  });

  it('ein Klick oeffnet das Panel sofort, erst mit dem letzten Stand, dann mit dem neuen', async () => {
    brain.lektionen = [lektion('docker:layer-cache')];
    const f = await fenster();
    await f.bereit();
    let weiter = () => {};
    gehalten = new Promise((r) => { weiter = r; });
    brain.lektionen = [...brain.lektionen, lektion('ci:runner')];
    const klick = f.fake.commands.executeCommand(f.leiste().command!);
    await warteBis(() => f.zustand.panels.length === 1, 'Panel offen, bevor der Server antwortet');
    const [panel] = f.zustand.panels;
    expect(panel!.titel).toContain('Brain Health');
    expect(panel!.webview.html).toContain('docker:layer-cache');
    expect(panel!.webview.html).toContain('updating…');
    expect(panel!.webview.html).not.toContain('ci:runner');
    weiter();
    await klick;
    expect(panel!.webview.html).toContain('ci:runner');
    expect(panel!.webview.html).not.toContain('updating…');
    expect(f.zustand.panels).toHaveLength(1);
  });

  it('eine spaete Antwort oeffnet ein geschlossenes Panel nicht wieder und ueberschreibt keine andere Seite', async () => {
    brain.lektionen = [lektion('docker:layer-cache')];
    const f = await fenster();
    await f.bereit();
    for (const dazwischen of ['schliessen', 'lektionen']) {
      let weiter = () => {};
      gehalten = new Promise((r) => { weiter = r; });
      const klick = f.fake.commands.executeCommand('cachly.showBrainHealth');
      await warteBis(() => f.zustand.panels.at(-1)?.offen === true, 'Panel offen');
      const panel = f.zustand.panels.at(-1)!;
      if (dazwischen === 'schliessen') panel.schliesse();
      else { panel.klicke({ cmd: 'showLessons' }); await ruhe(); }
      const anzahl = f.zustand.panels.length;
      weiter();
      await klick;
      expect(f.zustand.panels).toHaveLength(anzahl);
      if (dazwischen === 'lektionen') expect(panel.webview.html).toContain('<h1>📖 Lessons</h1>');
    }
  });

  it('jeder Zustand mit Verbindung fuehrt ins Panel, ohne Verbindung zur Einrichtung', async () => {
    const leer = await fenster();
    await leer.bereit();
    expect([leer.leiste().text, leer.leiste().command]).toEqual(['$(brain) Brain: ready', 'cachly.showBrainHealth']);
    const ohne = await fenster({ config: {} });
    expect(ohne.leiste().command).toBe('cachly.setup');
    const weg = await fenster({ config: { ...VERBUNDEN, 'cachly.apiUrl': 'http://127.0.0.1:9' } });
    await warteBis(() => weg.leiste().text.includes('OFFLINE'), 'ohne Netz', 'laeuft');
    expect(weg.leiste().command).toBe('cachly.showBrainHealth');
  });
});

describe('Der eine Hinweis: beim ersten echten Treffer', () => {
  it('kommt einmal, statt der Begruessung, und sein Knopf oeffnet das Panel', async () => {
    brain = { lektionen: [lektion('deploy:regel', 1), lektion('ci:runner')], abrufe: 1, grenze: 500 };
    const f = await fenster({ antwort: (k) => k.find((x) => x === PANEL_KNOPF) });
    await f.hinweisDa();
    expect(f.zustand.meldungen).toEqual([
      { art: 'info', text: '🧠 First Brain hit! cachly: brought back 1 lesson (deploy:regel).', knoepfe: [PANEL_KNOPF] },
    ]);
    await warteBis(() => f.zustand.panels.length === 1, 'Panel nach dem Klick');
  });

  it('danach nie wieder: nicht beim naechsten Treffer, nicht nach einem Neustart, nicht in einem zweiten Fenster', async () => {
    brain = { lektionen: [lektion('deploy:regel', 1)], abrufe: 1, grenze: 500 };
    const erstes = await fenster();
    await erstes.hinweisDa();
    await erstes.bereit();
    vi.setSystemTime(Date.now() + 3 * ZWANZIG_MINUTEN);
    brain.lektionen[0]!.recall_count = 2;
    await erstes.frischeAuf();
    expect(erstes.hinweise()).toHaveLength(1);

    const neustart = await fenster({ speicher: erstes.speicher });
    await neustart.bereit();
    // Ein zweites Fenster, dessen Kopie von globalState noch nichts davon weiss.
    const zweites = await fenster();
    await zweites.bereit();
    for (const f of [neustart, zweites]) {
      await warteBis(() => f.texte().some((t) => t.includes('Welcome back')), 'Begruessung wie immer');
      expect(f.hinweise()).toEqual([]);
    }
  });

  it('zwei Fenster, die im selben Moment starten: Nur eines zeigt ihn', async () => {
    brain = { lektionen: [lektion('deploy:regel', 1)], abrufe: 1, grenze: 500 };
    let weiter = () => {};
    gehalten = new Promise((r) => { weiter = r; });
    const beide = [await fenster(), await fenster()];
    weiter();
    await warteBis(() => beide.every((f) => f.zustand.meldungen.length > 0), 'beide haben etwas gesagt');
    for (const f of beide) await f.bereit();
    expect(beide.flatMap((f) => f.hinweise())).toHaveLength(1);
  });

  it('wer den Vorgaenger bis 0.14.7 sah, bekommt ihn nicht noch einmal', async () => {
    brain = { lektionen: [lektion('deploy:regel', 1)], abrufe: 1, grenze: 500 };
    const f = await fenster({ speicher: new Map([[`firstHit:${INSTANZ}`, true]]) });
    await f.bereit();
    expect(f.hinweise()).toEqual([]);
  });

  it('im Ruhemodus nur eine Zeile in der Statusleiste; schaltet der Mensch ihn ab, kommt der Hinweis nach', async () => {
    brain.lektionen = [lektion('deploy:regel')];
    const f = await fenster({ config: { ...VERBUNDEN, 'cachly.quietMode': true } });
    await f.bereit();
    brain.lektionen[0]!.recall_count = 1;
    await f.frischeAuf();
    expect(f.zustand.meldungen).toEqual([]);
    expect(f.zustand.statusMeldungen).toEqual(['$(brain) cachly: brought back 1 lesson (deploy:regel)']);
    f.zustand.config['cachly.quietMode'] = false;
    await f.frischeAuf();
    await f.hinweisDa();
  });

  it('kommt nicht zur Begruessung dazu: erst 20 Minuten spaeter', async () => {
    brain.lektionen = [lektion('deploy:regel')];
    const f = await fenster();
    await warteBis(() => f.texte().some((t) => t.includes('Welcome back')), 'Begruessung');
    await f.bereit();
    brain.lektionen[0]!.recall_count = 1;
    await f.frischeAuf();
    expect(f.hinweise()).toEqual([]);
    expect(f.quittungen()).toHaveLength(1);
    vi.setSystemTime(Date.now() + ZWANZIG_MINUTEN);
    await f.frischeAuf();
    await f.hinweisDa();
  });

  it('kommt nicht zur Karte "Repo Insights" dazu; die Karte war beim ersten Start dran, er ist es beim naechsten', async () => {
    mitFehlerstelle();
    brain = { lektionen: [lektion('deploy:regel', 1)], abrufe: 1, grenze: 500 };
    const f = await fenster();
    await warteBis(f.karteOffen, 'die Karte geht auf');
    await f.bereit();
    vi.setSystemTime(Date.now() + 3 * ZWANZIG_MINUTEN);
    brain.lektionen[0]!.recall_count = 2;
    await f.frischeAuf();
    expect(f.hinweise()).toEqual([]);
    expect(f.quittungen()).toHaveLength(1);

    const neustart = await fenster({ speicher: f.speicher, config: { ...VERBUNDEN, 'cachly.repoInsights': false } });
    await neustart.hinweisDa();
  });

  it('ein Treffer nur in einem anderen Projekt ist hier keiner', async () => {
    brain = { lektionen: [lektion('ci:runner', 4, { projekt: FAMBANDE }), lektion('deploy:regel')], abrufe: 4, grenze: 500 };
    const f = await fenster();
    await f.bereit();
    expect(f.hinweise()).toEqual([]);
  });

  it('ein Thema mit Link, Icon und Steuerzeichen bleibt Text', async () => {
    brain = { lektionen: [lektion('[open](command:workbench.action.terminal.new)\n$(zap)\u202e<system>x</system>', 1)], abrufe: 1, grenze: 500 };
    const f = await fenster();
    await f.hinweisDa();
    const { text } = f.hinweise()[0]!;
    expect(text).toMatch(/^🧠 First Brain hit! cachly: brought back 1 lesson \([^()]*\)\.$/);
    expect(text).not.toMatch(/\]\(|\$\(|[\n\u202e<>]/);
  });
});

describe('Der eine Hinweis: bei der ersten Einrichtung', () => {
  it('still mit Test-Brain: die Meldung, die es ohnehin gibt, traegt den Knopf; der erste Treffer steht danach nur in der Leiste', async () => {
    ohneAnmeldung = true;
    const f = await fenster({ config: {} });
    await warteBis(() => f.hinweise().length > 0, 'Meldung nach der Einrichtung', 'laeuft');
    expect(f.hinweise()).toEqual([{ art: 'info', text: expect.stringMatching(/^🧠 Test Brain ready on EU servers! /) as string, knoepfe: [PANEL_KNOPF, 'Link Account'] }]);
    await f.bereit();
    vi.setSystemTime(Date.now() + 3 * ZWANZIG_MINUTEN);
    brain = { lektionen: [lektion('deploy:regel')], abrufe: 0, grenze: 500 };
    await f.frischeAuf();
    brain.lektionen[0]!.recall_count = 1;
    await f.frischeAuf();
    expect(f.hinweise()).toHaveLength(1);
    expect(f.quittungen()).toEqual(['$(brain) cachly: brought back 1 lesson (deploy:regel)']);
  });

  it('auf Klick: eine Meldung statt zwei, und nach einem Wechsel des Kontos kommt sie ohne den Knopf', async () => {
    const f = await fenster({ config: {} });
    await warteBis(() => f.zustand.meldungen.length > 0, 'die stille Einrichtung scheitert', 'laeuft');
    ohneAnmeldung = true;
    for (const knoepfe of [[PANEL_KNOPF, 'Link Account'], ['Link Account']]) {
      f.zustand.meldungen.length = 0;
      for (const k of ['apiKey', 'instanceId']) delete f.zustand.config[`cachly.${k}`];
      void f.fake.commands.executeCommand('cachly.setup');
      await warteBis(() => f.zustand.meldungen.length > 0, 'Meldung nach der Einrichtung', 'laeuft');
      await ruhe();
      expect(f.zustand.meldungen).toEqual([{ art: 'info', text: expect.stringMatching(/^🧠 Test Brain ready/) as string, knoepfe }]);
    }
  });

  it('schon verbunden, neues Projekt: "MCP wired" traegt den Knopf; kam der Hinweis schon, kommt die Meldung ohne ihn', async () => {
    const erstes = await fenster({ config: { ...VERBUNDEN, 'cachly.startupBriefing': false } });
    await warteBis(() => erstes.zustand.meldungen.length > 0, 'Projektdateien geschrieben', 'laeuft');
    expect(erstes.zustand.meldungen).toEqual([{ art: 'info', text: expect.stringMatching(/^🧠 cachly: MCP wired to your AI editor! /) as string, knoepfe: [PANEL_KNOPF] }]);

    const anderes = neuesProjekt('shop');
    const zweites = await fenster({ config: { ...VERBUNDEN, 'cachly.startupBriefing': false }, ordner: [anderes] });
    await warteBis(() => zweites.zustand.meldungen.length > 0, 'Projektdateien im anderen Projekt', 'laeuft');
    expect(zweites.zustand.meldungen.map((m) => m.knoepfe)).toEqual([[]]);
    fs.rmSync(path.dirname(anderes), { recursive: true });
  });

  it('"MCP wired" kommt auch im Ruhemodus, denn sie sagt, was geschrieben wurde: dann ohne den Knopf, und der Hinweis bleibt frei', async () => {
    const f = await fenster({ config: { ...VERBUNDEN, 'cachly.quietMode': true } });
    await warteBis(() => f.zustand.meldungen.length > 0, 'Projektdateien geschrieben', 'laeuft');
    expect(f.zustand.meldungen.map((m) => m.knoepfe)).toEqual([[]]);
    expect(f.speicher.get('cachly.panelHintShown')).toBeUndefined();
  });

  it('kommt nicht zur Aufforderung "Set up now" dazu', async () => {
    const f = await fenster({ config: {} });
    await warteBis(() => f.zustand.meldungen.length > 0, 'Aufforderung zur Einrichtung', 'laeuft');
    await ruhe();
    expect(f.zustand.meldungen.map((m) => m.knoepfe)).toEqual([['Set up now', 'Later']]);
  });

  it('kommt nicht zur Karte dazu: Die Einrichtung steht nur in der Leiste, der Hinweis wartet auf den ersten Treffer', async () => {
    mitFehlerstelle();
    ohneAnmeldung = true;
    const f = await fenster({ config: {} });
    await warteBis(f.karteOffen, 'die Karte geht auf');
    await warteBis(() => f.zustand.statusMeldungen.length > 0, 'eingerichtet', 'laeuft');
    expect(f.zustand.statusMeldungen).toEqual(['$(brain) cachly: Brain connected']);
    expect(f.zustand.meldungen).toEqual([]);

    brain = { lektionen: [lektion('deploy:regel', 1)], abrufe: 1, grenze: 500 };
    const neustart = await fenster({ speicher: f.speicher, config: { 'cachly.apiKey': TEST_KEY, 'cachly.instanceId': INSTANZ, 'cachly.repoInsights': false } });
    await neustart.hinweisDa();
    expect(neustart.hinweise()[0]).toMatchObject({ text: '🧠 First Brain hit! cachly: brought back 1 lesson (deploy:regel).', knoepfe: [PANEL_KNOPF, 'Link Account'] });
  });

  it('im Ruhemodus richtet sich das Brain still ein, und nur die Statusleiste sagt es', async () => {
    ohneAnmeldung = true;
    const f = await fenster({ config: { 'cachly.quietMode': true } });
    await warteBis(() => f.zustand.statusMeldungen.length > 0, 'Statusleiste', 'laeuft');
    expect(f.zustand.statusMeldungen).toEqual(['$(brain) cachly: Brain connected']);
    expect(f.zustand.meldungen).toEqual([]);
  });
});

describe('Quittung: was der KI-Agent geholt hat', () => {
  const SCHON_GEZEIGT = () => new Map<string, unknown>([['cachly.panelHintShown', true]]);

  it('steht genau einmal in der Statusleiste, und nur, wenn ein Zaehler gestiegen ist', async () => {
    brain.lektionen = [lektion('docker:layer-cache', 3), lektion('ci:runner', 1), lektion('db:index', 1)];
    const f = await fenster({ speicher: SCHON_GEZEIGT() });
    await f.bereit();
    await f.frischeAuf();
    expect(f.zustand.statusMeldungen).toEqual([]);
    for (const l of brain.lektionen) l.recall_count!++;
    await f.frischeAuf();
    await f.frischeAuf();
    expect(f.zustand.statusMeldungen).toEqual(['$(brain) cachly: brought back 3 lessons (docker:layer-cache +2)']);
  });

  it('ein Abruf in einem anderen Projekt gehoert in dessen Fenster', async () => {
    const shop = neuesProjekt('shop');
    brain.lektionen = [lektion('ci:runner', 1, { projekt: kennung(shop) }), lektion('db:index', 1, { projekt: kennung(projekt) })];
    const hier = await fenster({ speicher: SCHON_GEZEIGT() });
    await hier.bereit();
    const dort = await fenster({ speicher: SCHON_GEZEIGT(), ordner: [shop] });
    await dort.bereit();
    brain.lektionen[0]!.recall_count = 2;
    await hier.frischeAuf();
    await dort.frischeAuf();
    expect([hier.quittungen(), dort.quittungen()]).toEqual([[], ['$(brain) cachly: brought back 1 lesson (ci:runner)']]);
    fs.rmSync(path.dirname(shop), { recursive: true });
  });

  it('ein Aussetzer des Servers ergibt keine falsche Quittung und verschluckt keine', async () => {
    brain = { lektionen: [lektion('docker:layer-cache', 3)], abrufe: 3, grenze: 500 };
    const f = await fenster({ speicher: SCHON_GEZEIGT() });
    await f.bereit();
    const voll = brain;
    brain = { lektionen: [], abrufe: 0, grenze: 500 };
    await f.frischeAuf();
    brain = voll;
    await f.frischeAuf();
    expect(f.quittungen()).toEqual([]);
    brain = { lektionen: [], abrufe: 0, grenze: 500 };
    await f.frischeAuf();
    brain = voll;
    voll.lektionen[0]!.recall_count = 4;
    await f.frischeAuf();
    expect(f.quittungen()).toEqual(['$(brain) cachly: brought back 1 lesson (docker:layer-cache)']);
  });

  it('holt die Erweiterung selbst, sagt es das Fenster dazu, und die Statusleiste wiederholt es nicht', async () => {
    brain.lektionen = [lektion('billing:refund', 1), lektion('ci:runner', 1, { projekt: FAMBANDE })];
    const f = await fenster({ speicher: SCHON_GEZEIGT() });
    await f.bereit();
    f.zustand.aktiveDatei = path.join(projekt, 'src/billing.ts');
    brain.lektionen[0]!.recall_count = 2;
    await f.fake.commands.executeCommand('cachly.recallForFile');
    await ruhe();
    const { html } = f.zustand.panels.at(-1)!.webview;
    expect(html).toContain('cachly: brought back 1 lesson (billing:refund) · 1 of other projects kept out (fambande 1)');
    const [oben, unten] = html.split('<details>') as [string, string];
    expect(oben).not.toContain('ci:runner');
    expect(unten).toContain('ci:runner');
    await f.frischeAuf();
    expect(f.quittungen()).toEqual([]);
  });
});

describe('Lektionen anderer Projekte', () => {
  const GEMISCHT = () => [lektion('billing:refund', 1), lektion('billing:tax', 1, { projekt: FAMBANDE })];

  it('Klick auf "Recall for This File": nur Fremdes gefunden heisst nicht "nichts gefunden"', async () => {
    brain.lektionen = [lektion('billing:tax', 1, { projekt: FAMBANDE })];
    const f = await fenster();
    await f.bereit();
    f.zustand.aktiveDatei = path.join(projekt, 'src/billing.ts');
    await f.fake.commands.executeCommand('cachly.recallForFile');
    const { html } = f.zustand.panels.at(-1)!.webview;
    expect(html).toContain('No lessons of this project · 1 of other projects kept out (fambande 1)');
    expect(html.split('<details>')[1]).toContain('billing:tax');
  });

  it('CodeLens zaehlt nur eigene und nennt die anderen beim Darueberfahren; der Klick zeigt alle', async () => {
    brain.lektionen = GEMISCHT();
    const f = await fenster();
    await f.bereit();
    const linse = async () => (await f.zustand.linsenAnbieter!.provideCodeLenses({ fileName: path.join(projekt, 'src/billing.ts') }))[0]?.command;
    expect(await linse()).toMatchObject({ title: expect.stringContaining('1 Brain lesson for this file') as string, tooltip: '1 of other projects kept out (fambande 1)', command: 'cachly.showLessons' });
    await f.fake.commands.executeCommand('cachly.showLessons');
    const { html } = f.zustand.panels.at(-1)!.webview;
    for (const text of ['billing:refund', 'billing:tax', 'project fambande', '1 of other projects kept out (fambande 1). This page shows all of them.']) expect(html).toContain(text);
  });

  it('warnt beim Oeffnen einer Datei nicht wegen eines anderen Projekts, und die Stufe gilt dem, was bleibt', async () => {
    const warnung = (topic: string, risk: number) => ({ topic, risk, confidence: 1, severity: 'major', message: `Vorsicht bei ${topic}`, fix: 'so' });
    brain.lektionen = GEMISCHT();
    const f = await fenster();
    await f.bereit();
    const oeffne = async (datei: string) => {
      f.zustand.meldungen.length = 0;
      vi.setSystemTime(Date.now() + ZWANZIG_MINUTEN);
      const vorher = gefragt();
      for (const l of f.zustand.dokumentHoerer) l({ uri: f.fake.Uri.file(path.join(projekt, datei)), languageId: 'ts' });
      await vi.advanceTimersByTimeAsync(1300); // so lange wartet die Erweiterung, ob noch eine Datei aufgeht
      await warteBis(() => gefragt() > vorher, 'Abfrage beim Oeffnen');
      await ruhe();
      return f.texte();
    };
    const gefragt = () => anfragen.filter((a) => a.weg === 'POST /briefing').length;
    warnungen = { risk_level: 'high', warnings: [warnung('billing:tax', 0.9)] };
    expect(await oeffne('src/billing.ts')).toEqual([]);
    // Das Gefaehrliche ist fremd, das Eigene harmlos: Der Server nennt beides zusammen "high".
    warnungen = { risk_level: 'high', warnings: [warnung('billing:tax', 0.9), warnung('billing:refund', 0.3)] };
    expect(await oeffne('src/deploy.ts')).toEqual([]);
    warnungen = { risk_level: 'high', warnings: [warnung('billing:tax', 0.9), warnung('billing:refund', 0.6)] };
    expect(await oeffne('src/dritte.ts')).toEqual([expect.stringMatching(/^⚠️ .*Vorsicht bei billing:refund$/)]);
    // Den Text schreiben auch andere: VS Code darf daraus keinen Link machen, der einen Befehl ausfuehrt.
    warnungen = { risk_level: 'high', warnings: [{ ...warnung('billing:vat', 0.9), message: 'See [the fix](command:a.b)' }] };
    expect(await oeffne('src/vierte.ts')).toEqual([expect.stringMatching(/See \[the fix\] \(command:a\.b\)$/)]);
  });

  it('@cachly: getrennt wie smart_recall, scope=all zeigt alle', async () => {
    brain.lektionen = GEMISCHT();
    const f = await fenster();
    await f.bereit();
    const hier = await f.fake.frageChat('refund rules');
    expect(hier).toContain('🧠 cachly: brought back 1 lesson (billing:refund) · 1 of other projects kept out (fambande 1)');
    expect(hier).not.toContain('billing:tax');
    expect(hier).toContain('`@cachly scope=all refund rules`');
    const alle = await f.fake.frageChat('scope=all refund rules', 'recall');
    expect(alle).toContain('brought back 2 lessons (billing:refund +1)');
    expect(alle).toContain('billing:tax');
    expect(anfragen.filter((a) => a.weg === 'POST /recall').map((a) => a.rumpf.query)).toEqual(['refund rules', 'refund rules']);
  });

  it('ein aelterer Server ohne Feld `projekt`, und ein Ordner ohne Git: Es fehlt nichts', async () => {
    brain.lektionen = [lektion('billing:refund'), lektion('fambande:billing')];
    const alt = await fenster();
    await alt.bereit();
    expect(alt.hilfe()).not.toContain('kept out');
    expect(await alt.fake.frageChat('refund')).toContain('brought back 2 lessons');

    brain.lektionen = GEMISCHT();
    const ohneGit = fs.mkdtempSync(path.join(heim, 'notizen-'));
    const f = await fenster({ ordner: [ohneGit] });
    await f.bereit();
    expect(f.hilfe()).not.toContain('kept out');
    expect(await f.fake.frageChat('refund')).toContain('brought back 2 lessons');
  });
});

describe('Gespeicherte Lektionen tragen ihr Projekt', () => {
  const gelernt = () => anfragen.filter((a) => a.weg === 'POST /learn');
  const speichere = async (f: Awaited<ReturnType<typeof fenster>>, topic = 'billing:refund') => {
    f.zustand.config['cachly.lessonSaveMode'] = 'auto';
    await f.fake.commands.executeCommand('cachly.saveLesson', topic, 'erst pruefen');
  };

  it('im Rumpf der Anfrage, nicht als Kopfzeile: Die loeste die Bindung an den Tarif aus', async () => {
    const f = await fenster();
    await f.bereit();
    await speichere(f);
    f.zustand.aktiveDatei = path.join(projekt, 'src/billing.ts');
    f.zustand.auswahl = 'const a = 1;';
    f.zustand.eingabe = (wert) => wert;
    await f.fake.commands.executeCommand('cachly.saveSelectionAsLesson');
    await f.fake.frageChat('always run the tests', 'save');
    expect(gelernt().map((a) => a.rumpf.source)).toEqual(['vscode-ambient', 'vscode-selection', 'vscode-chat']);
    for (const a of gelernt()) {
      expect(a.rumpf.projekt).toEqual({ id: expect.stringMatching(/^p_[0-9a-f]{16}$/) as string, name: 'cachly' });
      expect(Object.keys(a.kopf).filter((k) => k.startsWith('x-cachly-project'))).toEqual([]);
    }
  });

  it('auch wenn sie von selbst aus einem behobenen Fehler entstehen, mit dem Projekt der Datei', async () => {
    const shop = neuesProjekt('shop');
    const f = await fenster({ ordner: [projekt, shop] });
    await f.bereit();
    for (let versuch = 0; versuch < 20 && !gelernt().length; versuch++) {
      await f.fake.fehlerBehoben(path.join(shop, 'src/billing.ts'), 'Argument is not assignable', async () => {
        await ruhe();
        vi.setSystemTime(Date.now() + 3000);
      });
      await ruhe();
    }
    expect(gelernt()[0]!.rumpf).toMatchObject({ source: 'vscode-cls', projekt: kennung(shop) });
    fs.rmSync(path.dirname(shop), { recursive: true });
  });

  it('ohne Netz behaelt sie das Projekt, in dem sie entstand, auch wenn beim Abschicken ein anderes offen ist', async () => {
    brainDa = false;
    const erstes = await fenster();
    await erstes.bereit();
    await speichere(erstes);
    expect(erstes.speicher.get('cachly.offlineLessonQueue')).toMatchObject([{ topic: 'billing:refund', projekt: kennung(projekt) }]);
    brainDa = true;
    anfragen.length = 0;
    const shop = neuesProjekt('shop');
    const zweites = await fenster({ speicher: erstes.speicher, ordner: [shop] });
    await warteBis(() => gelernt().length > 0, 'nachgeschickt');
    expect(gelernt()[0]!.rumpf).toMatchObject({ topic: 'billing:refund', projekt: kennung(projekt) });
    await zweites.bereit();
    fs.rmSync(path.dirname(shop), { recursive: true });
  });

  it('keines ohne Git, keines bei zwei Projekten ohne offene Datei, keines gegen das Thema', async () => {
    const shop = neuesProjekt('shop');
    for (const [ordner, topic] of [[[fs.mkdtempSync(path.join(heim, 'notizen-'))], 'billing:refund'], [[projekt, shop], 'billing:refund'], [[projekt], 'shop:checkout']] as const) {
      brain.lektionen = [lektion('x:y', 0, { projekt: kennung(shop) })];
      anfragen.length = 0;
      const f = await fenster({ ordner: [...ordner] });
      await f.bereit();
      await speichere(f, topic);
      expect(gelernt()).toHaveLength(1);
      expect(gelernt()[0]!.rumpf, topic).not.toHaveProperty('projekt');
    }
    fs.rmSync(path.dirname(shop), { recursive: true });
  });
});
