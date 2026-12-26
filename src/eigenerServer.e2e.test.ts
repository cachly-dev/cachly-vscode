// Abfang-Test: Mit einem eigenen Server geht nichts an api.cachly.dev und nichts an mcp.cachly.dev.
//
// ── Aufbau ───────────────────────────────────────────────────────────────────
//
// Ein kleiner Server auf 127.0.0.1 spielt den eigenen Server und schreibt jede Anfrage mit. Die
// Netzsperre (__fixtures__/netzsperre.cjs) laesst nur Verbindungen zu diesem Rechner zu und
// schreibt jeden anderen Versuch mit, auch aus Kindprozessen. Nichts hier verlaesst den Rechner,
// der Schluessel ist erfunden.
//
// Es laufen echte Prozesse: die Hook-Skripte mit dem echten Buendel, der Git-Hook durch ein
// echtes `git commit`, die GitHub-Action mit ihrem echten Skript.
//
// ── Gegenproben ──────────────────────────────────────────────────────────────
//
// Ein leeres Protokoll beweist nur etwas, wenn derselbe Ablauf es sonst fuellt. Darum gibt es zu
// jeder Stelle denselben Ablauf ohne eigenen Server (oder mit dem Stand von 0.14.6): Dort MUSS
// api.cachly.dev oder mcp.cachly.dev im Protokoll stehen.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawn, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { AMBIENT_SCRIPT_NAMES, HOOK_BUENDEL } from './lib/ambient';
import { installiereAmbientHooks, installiereClsHook, installiereCopilotHooks } from './lib/projektHooks';

vi.mock('vscode', () => import('./__fixtures__/fakeVscode'));
vi.mock('os', async (importOriginal) => {
  const orig = await importOriginal<typeof import('os')>();
  const pfad = await import('path');
  const homedir = () =>
    (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME ?? pfad.join(orig.tmpdir(), 'cachly-test-kein-heim');
  return { ...orig, homedir, default: { ...orig, homedir } };
});

// Echte Prozesse auf einem Runner, den sich viele Laeufe teilen: Die 20 s aus vitest.config.ts sind dafuer knapp.
vi.setConfig({ testTimeout: 90_000 });

const hier = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const ERWEITERUNG = hier('..');
const BUENDEL = path.join(ERWEITERUNG, 'hooks', HOOK_BUENDEL);
const ACTION = path.join(ERWEITERUNG, '..', 'github-action', 'action.yml');

const SCHLUESSEL = 'cky_live_AbfangTestNurErfunden0000000';
const INSTANZ = '8e03addd-a2d9-406e-bcbb-d6d8c938a3d0';
const PROMPT = 'wie behebe ich den fehlgeschlagenen Deploy der Rechnungen';
const VORGABE = 'https://api.cachly.dev';

/** Die Erweiterung laeuft mit falscher Uhr, die Kindprozesse nicht. */
const echtesSetTimeout = setTimeout;

// ── Der eigene Server ────────────────────────────────────────────────────────

interface Anfrage { pfad: string; auth?: string; rumpf: string }
let server: http.Server;
let eigener = '';
const anfragen: Anfrage[] = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const teile: Buffer[] = [];
    req.on('data', (t: Buffer) => teile.push(t));
    req.on('end', () => {
      anfragen.push({ pfad: req.url ?? '', auth: req.headers.authorization, rumpf: Buffer.concat(teile).toString('utf8') });
      res.setHeader('Content-Type', 'application/json');
      res.end(req.url?.includes('/export')
        ? '{"lessons":[{"topic":"deploy:rechnungen","outcome":"success","what_worked":"erst migrieren, dann deploy","ts":"2026-12-01T00:00:00Z"}]}'
        : '{}');
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  eigener = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); });

// ── Umgebung ─────────────────────────────────────────────────────────────────

let heim: string;
let projekt: string;
let werkzeug: string;
const aufraeumen: string[] = [];
const ordner = (name: string) => { const p = fs.mkdtempSync(path.join(os.tmpdir(), `cachly-abfang-${name}-`)); aufraeumen.push(p); return p; };
const lies = (...t: string[]) => fs.readFileSync(path.join(...t), 'utf8');
const schreibe = (datei: string, text: string) => { fs.mkdirSync(path.dirname(datei), { recursive: true }); fs.writeFileSync(datei, text); };

beforeEach(() => {
  anfragen.length = 0;
  heim = ordner('heim');
  projekt = ordner('projekt');
  werkzeug = ordner('werkzeug');
  schreibe(path.join(projekt, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/acme/app.git\n');
  schreibe(path.join(heim, '.cachly', 'credentials.json'), JSON.stringify({ apiKey: SCHLUESSEL, instanceId: INSTANZ }));
  (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME = heim;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
  delete (globalThis as { __CACHLY_TEST_HOME?: string }).__CACHLY_TEST_HOME;
  for (const p of aufraeumen.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

/** Fehlt ein Programm, entfaellt der Test. In der CI nicht: Dort waere ein still entfallener Netztest ein gruener Lauf ohne Beweis. */
function fehlt(...programme: string[]): boolean {
  const weg = programme.filter((p) => spawnSync(p, p === 'sh' ? ['-c', 'exit 0'] : ['--version'], { stdio: 'ignore' }).status !== 0);
  if (process.env.CI === 'true') expect(weg, 'fehlt in der CI').toEqual([]);
  return weg.length > 0;
}

/** Wohin wollte etwas, ausser zu diesem Rechner? Leert das Protokoll der Netzsperre. */
function nachDraussen(): string[] {
  const sperre = (globalThis as Record<symbol, unknown>)[Symbol.for('cachly.netzsperre')] as { abholen(): string[] };
  return [...new Set(sperre.abholen())].sort();
}

/** Startet ein Programm wie Claude Code, git oder ein Editor: ohne CACHLY_* in der Umgebung. Wartet auch auf abgekoppelte Kinder. */
async function starte(befehl: string, argumente: string[], o: { eingabe?: string; env?: Record<string, string> } = {}): Promise<string> {
  const temp = ordner('tmp'); // eigener Vorrat je Lauf, sonst fragt der zweite Hook nicht mehr
  const prozesse = path.join(temp, 'prozesse.log');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CACHLY_|CLAUDE)|_PROXY$/i.test(k)));
  Object.assign(env, {
    HOME: heim, USERPROFILE: heim, TMPDIR: temp, TEMP: temp, TMP: temp, CLAUDE_PROJECT_DIR: projekt,
    CACHLY_STARTWISSEN: '0', // der Start-Import fragt einen stummen Server 90 s lang weiter
    CACHLY_NETZSPERRE_LOG: process.env.CACHLY_NETZSPERRE_LOG, CACHLY_PROZESSE_LOG: prozesse,
    NODE_OPTIONS: `${process.env.NODE_OPTIONS} --require "${hier('./__fixtures__/prozesse.cjs').replace(/\\/g, '/')}"`,
    ...o.env,
  });
  let ausgabe = '';
  await new Promise<void>((fertig, scheitert) => {
    const kind = spawn(befehl, argumente, { cwd: projekt, env });
    kind.stdout.on('data', (d) => { ausgabe += d; });
    kind.stderr.on('data', (d) => { ausgabe += d; });
    kind.on('error', scheitert);
    kind.on('close', () => fertig());
    kind.stdin.on('error', () => undefined);
    kind.stdin.end(o.eingabe ?? '');
  });
  const laufend = () => {
    const zeilen = fs.existsSync(prozesse) ? lies(prozesse).split('\n') : [];
    return zeilen.filter((z) => z.startsWith('start')).length - zeilen.filter((z) => z.startsWith('ende')).length;
  };
  const ende = Date.now() + 40_000;
  for (let ruhig = 0; ruhig < 3; ruhig = laufend() > 0 ? 0 : ruhig + 1) {
    if (Date.now() > ende) throw new Error(`${befehl} ${argumente.join(' ')}: ein Kindprozess endet nicht\n${ausgabe}`);
    await new Promise((r) => echtesSetTimeout(r, 40));
  }
  return ausgabe;
}

// ── Die Erweiterung ──────────────────────────────────────────────────────────

type Fake = typeof import('./__fixtures__/fakeVscode');

/** VS Code startet mit diesem Projekt. `apiUrl` undefined: Der Mensch hat nichts eingestellt. */
async function vscode(apiUrl: string | undefined, vorher: (fake: Fake) => void = () => undefined, gemerkt: Record<string, unknown> = {}) {
  vi.resetModules();
  const fake = (await import('vscode')) as unknown as Fake;
  fake.zuruecksetzen();
  const ext = await import('./extension');
  Object.assign(fake.zustand.config, { 'cachly.apiUrl': apiUrl, 'cachly.apiKey': SCHLUESSEL, 'cachly.instanceId': INSTANZ });
  fake.zustand.ordner = [projekt];
  vorher(fake);
  const speicher = new Map<string, unknown>(Object.entries(gemerkt));
  const ablage = {
    get: (k: string, standard?: unknown) => (speicher.has(k) ? speicher.get(k) : standard),
    update: async (k: string, v: unknown) => { speicher.set(k, v); },
    keys: () => [...speicher.keys()],
  };
  ext.activate({
    subscriptions: [], extensionPath: ERWEITERUNG, extension: { packageJSON: JSON.parse(lies(ERWEITERUNG, 'package.json')) },
    globalState: ablage, workspaceState: ablage, globalStorageUri: fake.Uri.file(path.join(heim, '.vscode-server/data/User/globalStorage/cachly-dev.cachly-brain')),
  } as never);
  return { fake, ext, ablage };
}

/** Hat die Erweiterung noch etwas offen: eine Datei, eine Verbindung, ein Kindprozess (der Import der Git-Geschichte)? */
function unterwegs(): string[] {
  server.closeIdleConnections(); // sonst zaehlen auch Verbindungen, auf denen nichts mehr kommt
  return process.getActiveResourcesInfo().filter((r) => /^(FSReq|ProcessWrap|GetAddrInfo|TCPConnect|TCPSocket|TLS)/.test(r));
}

/**
 * VS Code geht zu. Was die Erweiterung noch unterwegs hatte, soll ankommen, bevor der Test auf die
 * Programme schaut, die ohne sie laufen. Gibt zurueck, wohin sie ausserhalb dieses Rechners wollte.
 *
 * Gewartet wird, bis wirklich nichts mehr laeuft, nicht eine feste Zeit: Auf einem langsamen Rechner
 * der CI kam sonst nach dem Ende noch eine Anfrage, und sie zaehlte bei den Programmen mit.
 */
async function beende(ext: { deactivate(): void }): Promise<string[]> {
  ext.deactivate();
  vi.clearAllTimers(); // mit dem Prozess enden auch seine Zeitgeber
  const draussen: string[] = [];
  const ende = Date.now() + 40_000;
  for (let ruhig = 0; ruhig < 4; ruhig = unterwegs().length ? 0 : ruhig + 1) {
    if (Date.now() > ende) throw new Error(`die Erweiterung kommt nicht zur Ruhe: ${unterwegs().join(', ')}`);
    await new Promise((r) => echtesSetTimeout(r, 10));
    draussen.push(...nachDraussen());
  }
  anfragen.length = 0;
  return [...new Set(draussen)].sort();
}

async function warteBis(bedingung: () => boolean, was: string): Promise<void> {
  const ende = Date.now() + 30_000;
  while (!bedingung()) {
    if (Date.now() > ende) throw new Error(`Zeit abgelaufen: ${was}`);
    await vi.advanceTimersByTimeAsync(50);
    await new Promise((r) => setImmediate(r));
  }
}

// ── Die Programme, die ohne die Erweiterung laufen ───────────────────────────

const HOOKS: Record<string, object> = {
  [AMBIENT_SCRIPT_NAMES.SessionStart]: { hook_event_name: 'SessionStart', session_id: 's1', source: 'startup' },
  [AMBIENT_SCRIPT_NAMES.UserPromptSubmit]: { hook_event_name: 'UserPromptSubmit', session_id: 's1', prompt: PROMPT },
  [AMBIENT_SCRIPT_NAMES.PreToolUse]: { hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'Edit', tool_input: { file_path: 'src/rechnung.ts' } },
  [AMBIENT_SCRIPT_NAMES.Stop]: { hook_event_name: 'Stop', session_id: 's1', last_assistant_message: 'Fixed the deploy bug. The root cause was a missing migration, fixed by running it first.' },
};

/** Wie Claude Code (.claude/hooks) und Copilot (.github/hooks). */
async function hooksLaufen(): Promise<void> {
  const copilot = path.join(projekt, '.github', 'hooks', 'cachly-ambient-copilot.mjs');
  await Promise.all([
    ...Object.entries(HOOKS).map(([skript, nutzlast]) => [[path.join(projekt, '.claude', 'hooks', skript)], nutzlast] as const),
    [[copilot, 'sessionStart'], { sessionId: 's1', source: 'startup', cwd: projekt }] as const,
    [[copilot, 'userPromptSubmitted'], { sessionId: 's1', prompt: PROMPT, cwd: projekt }] as const,
  ].map(([argumente, nutzlast]) => starte(process.execPath, [...argumente], { eingabe: JSON.stringify(nutzlast) })));
}

/** Ein `npx` und ein `curl`, die nichts ins Netz lassen; davor ein `node`, neben dem der Git-Hook unser npx findet. */
function werkzeugPfad(): string {
  const bin = path.join(werkzeug, 'bin');
  if (fs.existsSync(bin)) return bin + path.delimiter + process.env.PATH;
  fs.mkdirSync(bin);
  const node = path.join(bin, process.platform === 'win32' ? 'node.exe' : 'node');
  fs.copyFileSync(process.execPath, node, fs.constants.COPYFILE_FICLONE);
  schreibe(path.join(bin, 'node_modules', 'npm', 'bin', 'npx-cli.js'), lies(hier('./__fixtures__/npx-ersatz.cjs')));
  schreibe(path.join(bin, 'npx'), `#!/bin/sh\nexec "${node}" "${path.join(bin, 'node_modules', 'npm', 'bin', 'npx-cli.js')}" "$@"\n`);
  const curl = spawnSync('sh', ['-c', 'command -v curl'], { encoding: 'utf8' }).stdout.trim();
  schreibe(path.join(bin, 'curl'), `#!/bin/sh
for ziel in "$@"; do :; done
case "$ziel" in
  http://127.0.0.1:*) exec "${curl}" "$@" ;;
  https://*) printf '%s:443\\n' "$(printf %s "$ziel" | cut -d/ -f3)" >> "$CACHLY_NETZSPERRE_LOG"; exit 7 ;;
  *) echo "unerwartetes Ziel $ziel" >&2; exit 2 ;;
esac
`);
  for (const f of ['npx', 'curl']) fs.chmodSync(path.join(bin, f), 0o755);
  return bin + path.delimiter + process.env.PATH;
}

async function commit(): Promise<void> {
  const git = (...a: string[]) => starte('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.git/hooks', ...a], { env: { PATH: werkzeugPfad() } });
  await git('init', '-q');
  schreibe(path.join(projekt, 'rechnung.ts'), String(Math.random()));
  await git('add', 'rechnung.ts');
  await git('commit', '-q', '-m', 'fix: deploy der rechnungen');
}

/**
 * Fuehrt einen Schritt der echten GitHub-Action aus (sdk/github-action/action.yml), mit den Eingaben,
 * die in der geschriebenen `.github/workflows/cachly.yml` stehen, und ihren Vorgaben fuer den Rest.
 */
async function action(modus: 'learn' | 'scan'): Promise<void> {
  const yml = lies(ACTION).replace(/\r\n/g, '\n');
  const eingaben: Record<string, string> = {};
  for (const [, name, rumpf] of yml.slice(0, yml.indexOf('\noutputs:')).matchAll(/^ {2}([a-z-]+):\n((?: {4}.*\n| *\n)+)/gm)) {
    eingaben[name] = /^ {4}default: '?(.*?)'?$/m.exec(rumpf)?.[1] ?? '';
  }
  const workflow = lies(projekt, '.github', 'workflows', 'cachly.yml');
  const schritt = workflow.split('- uses: ').find((t) => t.startsWith('cachly-dev/') && t.includes(`mode: ${modus}`))!;
  for (const [, name, wert] of schritt.matchAll(/^ {10}([a-z-]+): '?(.*?)'?$/gm)) eingaben[name] = wert;
  Object.assign(eingaben, { 'api-key': SCHLUESSEL, 'pr-number': '', 'pr-title': PROMPT, 'pr-body': '' }); // was GitHub aus Secrets und Ereignis einsetzt
  const einsetzen = (t: string) => t.replace(/\$\{\{ inputs\.([a-z-]+) \}\}/g, (_, n: string) => eingaben[n]).replace(/\$\{\{.*?\}\}/g, '');

  const block = new RegExp(`\\n    - name: [^\\n]*\\n      id: ${modus}\\n[\\s\\S]*?(?=\\n    # ──|$)`).exec(yml)![0];
  const env = Object.fromEntries([.../\n {6}env:\n([\s\S]*?)\n {6}run:/.exec(block)![1].matchAll(/^ {8}([A-Z_]+): (.*)$/gm)].map(([, n, w]) => [n, einsetzen(w)]));
  const skript = einsetzen(block.slice(block.indexOf('run: |\n') + 7)).replace(/^ {8}/gm, '');
  await starte('bash', ['-c', skript], { env: { ...env, PATH: werkzeugPfad(), GITHUB_OUTPUT: path.join(werkzeug, 'output'), GITHUB_REPOSITORY: 'acme/app' } });
}

/** Verbindet sich mit einem gemeldeten MCP-Server so, wie es Copilot und Cursor tun. */
async function editorVerbindet(s: { url?: string; headers?: Record<string, string>; command?: string; args?: string[]; env?: Record<string, string> }): Promise<void> {
  if (s.url) await fetch(s.url, { method: 'POST', headers: s.headers, body: '{}' }).catch(() => undefined);
  else await starte(s.command!, s.args ?? [], { env: { ...s.env, PATH: werkzeugPfad() } });
}

/** Alles ging an den eigenen Server, mit dem Schluessel, und nirgends sonst hin. */
function nurEigener(): void {
  expect(nachDraussen()).toEqual([]);
  expect(anfragen.length, 'der eigene Server bekam nichts').toBeGreaterThan(0);
  expect([...new Set(anfragen.map((a) => a.auth))]).toEqual([`Bearer ${SCHLUESSEL}`]);
}

/** So liess 0.14.6 ein Projekt zurueck, auch wenn ein eigener Server eingestellt war. */
async function projektAus0146(): Promise<void> {
  await installiereAmbientHooks(projekt, INSTANZ, BUENDEL);
  await installiereCopilotHooks(projekt, INSTANZ, BUENDEL);
  await installiereClsHook(projekt, INSTANZ);
  schreibe(path.join(projekt, '.mcp.json'), JSON.stringify({
    mcpServers: { cachly: { command: 'npx', args: ['-y', '@cachly-dev/mcp-server@latest'], env: { CACHLY_API_URL: VORGABE, CACHLY_BRAIN_INSTANCE_ID: INSTANZ } } },
  }, null, 2));
}
const nenntServer = (...rel: string[]) => rel.every((r) => lies(projekt, r).includes(eigener));

// ── 1. Projekte, die schon eingerichtet sind ─────────────────────────────────

describe('Leck 1: ein Projekt aus 0.14.6', () => {
  it('Gegenprobe: ohne die neue Erweiterung gehen Prompt und Schluessel an api.cachly.dev', async () => {
    await projektAus0146();
    await hooksLaufen();
    expect(nachDraussen()).toEqual(['api.cachly.dev:443']);
    expect(anfragen).toEqual([]);
  });

  it('nach dem Start der Erweiterung sprechen alle Hooks nur noch mit dem eigenen Server', async () => {
    await projektAus0146();
    const { fake, ext } = await vscode(eigener);
    await warteBis(() => fake.zustand.meldungen.some((m) => /did not use your server/.test(m.text)), 'Meldung');
    expect(await beende(ext)).toEqual([]);

    await hooksLaufen();
    nurEigener();
    // Die Hooks haben wirklich gearbeitet: mit dem Prompt gesucht, am Ende gelernt.
    expect(anfragen.some((a) => a.rumpf.includes(PROMPT))).toBe(true);
    expect(anfragen.some((a) => a.pfad === `/api/v1/instances/${INSTANZ}/learn`)).toBe(true);

    const meldung = fake.zustand.meldungen.find((m) => /did not use your server/.test(m.text))!;
    expect(meldung.text).toContain(eigener);
    expect(meldung.text).toContain('Fixed in .claude/hooks, .github/hooks, .git/hooks/post-commit, .mcp.json.');
    expect(meldung.text).toContain('create a new API key on your server');
  });
});

// ── 2. Git-Hook ──────────────────────────────────────────────────────────────

describe('Leck 2: der Git-Hook, mit einem echten Commit', () => {
  it('Gegenprobe: ohne eigenen Server geht der Commit samt Schluessel an api.cachly.dev', async () => {
    if (fehlt('git', 'sh')) return;
    await installiereClsHook(projekt, INSTANZ);
    await commit();
    expect(nachDraussen()).toEqual(['api.cachly.dev:443']);
    expect(anfragen).toEqual([]);
  });

  it('neu eingerichtet: nur der eigene Server', async () => {
    if (fehlt('git', 'sh')) return;
    const { ext } = await vscode(eigener);
    await ext.writeWorkspaceFiles(eigener, SCHLUESSEL, INSTANZ);
    expect(await beende(ext)).toEqual([]);
    await commit();
    nurEigener();
    expect(anfragen.map((a) => a.pfad)).toEqual(['/api/v1/npx/cls-ingest']);
  });

  it('schon eingerichtet: nach dem Start der Erweiterung nur der eigene Server', async () => {
    if (fehlt('git', 'sh')) return;
    await projektAus0146();
    const { ext } = await vscode(eigener);
    await warteBis(() => nenntServer('.git/hooks/post-commit'), 'Git-Hook umgestellt');
    expect(await beende(ext)).toEqual([]);
    await commit();
    nurEigener();
  });

  it('der Ersatz fuer npx nimmt die Adresse wie das echte Paket', () => {
    const paket = path.join(ERWEITERUNG, '..', 'mcp', 'src', 'index.ts');
    if (!fs.existsSync(paket)) return; // im oeffentlichen Spiegel liegt sdk/mcp nicht daneben
    expect(lies(paket)).toContain("let API_URL = process.env.CACHLY_API_URL ?? 'https://api.cachly.dev';");
  });
});

// ── 3. CI-Dateien ────────────────────────────────────────────────────────────

describe('Leck 3: die CI-Datei, mit dem echten Skript der GitHub-Action', () => {
  const kannNicht = () => !fs.existsSync(ACTION) || fehlt('bash', 'curl'); // ACTION fehlt im oeffentlichen Spiegel
  const workflow = () => lies(projekt, '.github', 'workflows', 'cachly.yml');

  it('Gegenprobe: ohne eigenen Server senden learn und scan an api.cachly.dev', async () => {
    if (kannNicht()) return;
    const { ext } = await vscode(undefined);
    await ext.writeWorkspaceFiles(VORGABE, SCHLUESSEL, INSTANZ);
    expect(await beende(ext)).toEqual(['api.cachly.dev:443']);
    expect(workflow()).not.toContain('api-url');
    for (const modus of ['learn', 'scan'] as const) {
      await action(modus);
      expect(nachDraussen(), modus).toEqual(['api.cachly.dev:443']);
    }
  });

  it('neu geschrieben: learn und scan senden Schluessel und Titel nur an den eigenen Server', async () => {
    if (kannNicht()) return;
    const { ext } = await vscode(eigener);
    await ext.writeWorkspaceFiles(eigener, SCHLUESSEL, INSTANZ);
    expect(await beende(ext)).toEqual([]);
    expect(workflow().match(/api-url/g)).toHaveLength(2);
    await action('learn');
    await action('scan');
    nurEigener();
    expect(anfragen.map((a) => a.pfad)).toEqual(['/api/v1/npx/learn-git', `/api/v1/instances/${INSTANZ}/scan`]);
    expect(anfragen[1].rumpf).toContain(PROMPT);
  });

  it('eine vorhandene Datei bekommt den Server beim Start der Erweiterung', async () => {
    if (kannNicht()) return;
    const erst = await vscode(undefined);
    await erst.ext.writeWorkspaceFiles(VORGABE, SCHLUESSEL, INSTANZ);
    await beende(erst.ext);
    const { ext } = await vscode(eigener);
    await warteBis(() => nenntServer('.github/workflows/cachly.yml'), 'CI-Datei umgestellt');
    expect(await beende(ext)).toEqual([]);
    await action('scan');
    nurEigener();
  });

  it('GitLab: die Vorlage bekommt CACHLY_API_URL', async () => {
    schreibe(path.join(projekt, '.git', 'config'), '[remote "origin"]\n\turl = https://gitlab.com/acme/app.git\n');
    const { ext } = await vscode(eigener);
    await ext.writeWorkspaceFiles(eigener, SCHLUESSEL, INSTANZ);
    ext.deactivate();
    expect(lies(projekt, '.gitlab-ci.yml')).toContain(`variables:\n  CACHLY_INSTANCE_ID: "${INSTANZ}"\n  CACHLY_API_URL: '${eigener}'\n`);
  });
});

// ── 4. Copilot und Cursor ────────────────────────────────────────────────────

describe('Leck 4: der MCP-Server von Copilot und Cursor', () => {
  type Eintrag = Parameters<typeof editorVerbindet>[0];

  /** Startet das Programm und gibt den MCP-Server zurueck, den es von der Erweiterung bekommt. */
  async function gemeldet(programm: 'Cursor' | 'Copilot', apiUrl: string | undefined): Promise<Eintrag[]> {
    const server: Eintrag[] = [];
    const { fake, ext } = await vscode(apiUrl, (f) => {
      if (programm === 'Copilot') { f.zustand.mcpAnbieter = []; return; }
      f.zustand.appName = 'Cursor';
      f.zustand.cursorMcp = {
        registerServer: (e) => { server.push((e as { server: Eintrag }).server); },
        unregisterServer: () => { server.pop(); },
      };
    });
    for (const a of fake.zustand.mcpAnbieter ?? []) {
      server.push(...(a.provideMcpServerDefinitions() as Array<Eintrag & { uri?: unknown }>).map((d) => (d.uri ? { ...d, url: String(d.uri) } : d)));
    }
    expect(await beende(ext)).toEqual(apiUrl === undefined ? ['api.cachly.dev:443'] : []);
    return server;
  }

  it.each(['Cursor', 'Copilot'] as const)('%s, Gegenprobe: ohne eigenen Server geht der Schluessel an mcp.cachly.dev', async (programm) => {
    const server = await gemeldet(programm, undefined);
    expect(server).toHaveLength(1);
    await editorVerbindet(server[0]);
    expect(nachDraussen()).toEqual(['mcp.cachly.dev:443']);
    expect(server[0].headers?.Authorization).toBe(`Bearer ${SCHLUESSEL}`);
  });

  it.each(['Cursor', 'Copilot'] as const)('%s: mit eigenem Server ein lokaler Prozess, der nur mit ihm spricht', async (programm) => {
    if (fehlt('sh')) return;
    const server = await gemeldet(programm, eigener);
    expect(server).toHaveLength(1);
    expect(JSON.stringify(server)).not.toContain('mcp.cachly.dev');
    await editorVerbindet(server[0]);
    nurEigener();
    expect(anfragen.map((a) => a.pfad)).toEqual(['/api/v1/npx/server']);
  });

  it('Copilot: steht der Server schon in einer Projektdatei, kommt kein zweiter Prozess dazu', async () => {
    schreibe(path.join(projekt, '.mcp.json'), JSON.stringify({ mcpServers: { cachly: { command: 'npx', args: [], env: { CACHLY_API_URL: eigener } } } }));
    expect(await gemeldet('Copilot', eigener)).toEqual([]);
  });

  it.each(['Cursor', 'Copilot'] as const)('%s: eine unbrauchbare Adresse meldet gar keinen Server an', async (programm) => {
    expect(await gemeldet(programm, 'htps://brain.example.com')).toEqual([]);
  });
});

// ── 5. http:// und Tippfehler ────────────────────────────────────────────────

describe('Leck 5: eine Adresse, mit der sich nichts anfangen laesst', () => {
  const FALSCH = ['htps://brain.example.com', 'brain.example.com', 'http://brain.example.com:8080'];

  it.each(FALSCH)('%s: Erweiterung und Hooks senden nichts, und der Mensch liest, warum', async (apiUrl) => {
    await projektAus0146();
    const { fake, ext } = await vscode(apiUrl);
    await warteBis(() => lies(projekt, '.claude', 'hooks', AMBIENT_SCRIPT_NAMES.Stop).includes('invalid-address:'), 'Hooks gesperrt');
    await vi.advanceTimersByTimeAsync(10 * 60_000); // zehn Minuten: jeder Zeitgeber der Erweiterung war dran

    const leiste = fake.zustand.statusEintraege.at(-1)!;
    expect(leiste.text).toBe('$(warning) cachly: check server address');
    const hinweis = /cachly sends nothing/;
    expect(fake.zustand.meldungen.filter((m) => hinweis.test(m.text))).toHaveLength(1);

    // Alles, was sonst sendet: Einrichten, Speichern, Abrufen, Doctor, Import, Einladen, Panel.
    fake.zustand.config['cachly.lessonSaveMode'] = 'auto';
    for (const id of ['cachly.setup', 'cachly.fixConnection', 'cachly.saveLesson', 'cachly.recallForFile', 'cachly.importFromGit',
      'cachly.inviteTeammate', 'cachly.showBrainHealth', 'cachly.linkAccount', 'cachly.projectMemory.repair']) {
      const vorher = fake.zustand.meldungen.length;
      await fake.commands.executeCommand(id);
      expect(fake.zustand.meldungen.slice(vorher).some((m) => hinweis.test(m.text)), id).toBe(true);
    }
    await fake.commands.executeCommand('cachly.diagnose');
    expect(fake.zustand.meldungen.at(-1)?.text).toContain('Server address');
    await ext.writeWorkspaceFiles(apiUrl, SCHLUESSEL, INSTANZ);
    await ext.flushOfflineQueue();
    expect(anfragen).toEqual([]);
    expect(await beende(ext)).toEqual([]);

    await hooksLaufen();
    if (!fehlt('git', 'sh')) await commit();
    expect(nachDraussen()).toEqual([]);
    expect(anfragen).toEqual([]);
  });

  it('nichts geht verloren: Die Lektion wartet, und mit der richtigen Adresse kommt sie an, auch die Hooks', async () => {
    await projektAus0146();
    const { fake, ext, ablage } = await vscode('htps://brain.example.com');
    fake.zustand.config['cachly.lessonSaveMode'] = 'auto';
    await fake.commands.executeCommand('cachly.saveLesson', 'deploy:regel', 'erst migrieren');
    expect(ablage.get('cachly.offlineLessonQueue')).toMatchObject([{ topic: 'deploy:regel' }]);

    fake.einstellen('cachly.apiUrl', eigener);
    await warteBis(() => nenntServer('.git/hooks/post-commit'), 'Hooks auf dem richtigen Server');
    await ext.flushOfflineQueue();
    expect(anfragen.some((a) => a.pfad === `/api/v1/instances/${INSTANZ}/learn` && a.rumpf.includes('deploy:regel'))).toBe(true);
    // Gesendet hatte nichts, also auch keine Warnung, der Schluessel sei bei cachly gelandet.
    expect(fake.zustand.meldungen.some((m) => /did not use your server/.test(m.text))).toBe(false);
    expect(await beende(ext)).toEqual([]);
    await hooksLaufen();
    nurEigener();
  });

  it('http:// im eigenen Netz geht dorthin, nicht an api.cachly.dev', async () => {
    const { ext } = await vscode('http://brain.intern:8080');
    await ext.writeWorkspaceFiles('http://brain.intern:8080', SCHLUESSEL, INSTANZ);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await beende(ext)).toEqual(['brain.intern:8080']);
    await hooksLaufen();
    expect(nachDraussen()).toEqual(['brain.intern:8080']);
  });

  it('Gegenprobe: ohne Eintrag ist api.cachly.dev der Server', async () => {
    const { ext } = await vscode('');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await beende(ext)).toEqual(['api.cachly.dev:443']);
  });
});

// ── 6. Der eigene Server steht nur im Projekt ────────────────────────────────

describe('Leck 6: Nur das Projekt nennt den eigenen Server', () => {
  // Bis 0.14.2 galt die Adresse dort. Seither liest VS Code sie nur noch aus den Benutzer-Einstellungen und sagt der
  // Erweiterung nichts vom Rest. Darum steht sie hier in echten Dateien, nicht in den Einstellungen der Attrappe.
  const einstellungen = () => ({ 'cachly.instanceId': INSTANZ, 'cachly.apiUrl': eigener });
  const imProjekt = () => schreibe(path.join(projekt, '.vscode', 'settings.json'), `// Team\n${JSON.stringify(einstellungen(), null, 2)}\n`);
  const ORTE: Record<string, (fake: Fake) => void> = {
    '.vscode/settings.json': imProjekt,
    'team.code-workspace': (fake) => {
      fake.zustand.arbeitsbereichDatei = path.join(ordner('arbeitsbereich'), 'team.code-workspace');
      schreibe(fake.zustand.arbeitsbereichDatei, JSON.stringify({ folders: [{ path: projekt }], settings: einstellungen() }));
    },
    'devcontainer.json': (fake) => {
      fake.zustand.remoteName = 'dev-container';
      schreibe(path.join(heim, '.vscode-server/data/Machine/settings.json'), JSON.stringify(einstellungen()));
    },
  };
  const gesperrt = (wurzel = projekt) => lies(wurzel, '.claude', 'hooks', AMBIENT_SCRIPT_NAMES.Stop).includes('invalid-address:');
  /** 0.14.6 hatte in diesem Projekt schon gesendet. Das erfaehrt der Mensch, sobald alle Dateien gesperrt sind. */
  const gemeldet = (fake: Fake) => warteBis(
    () => fake.zustand.meldungen.some((m) => /could go to api\.cachly\.dev\. Stopped in \.claude\/hooks, /.test(m.text)), 'Meldung');

  it.each(Object.keys(ORTE))('%s: Es geht nichts an cachly und nichts dorthin, bis der Mensch entscheidet', async (ort) => {
    await projektAus0146();
    const { fake, ext } = await vscode(undefined, ORTE[ort]);
    await gemeldet(fake);
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(gesperrt()).toBe(true);
    expect(fake.zustand.statusEintraege.at(-1)!.text).toBe('$(warning) cachly: check server address');
    expect(fake.zustand.meldungen.map((m) => m.knoepfe)).toEqual([['Open settings', 'Use cachly cloud'], ['Show files']]);
    for (const id of ['cachly.setup', 'cachly.linkAccount', 'cachly.fixConnection']) {
      const vorher = fake.zustand.meldungen.length;
      await fake.commands.executeCommand(id);
      expect(fake.zustand.meldungen.slice(vorher), id).toMatchObject([{ text: expect.stringMatching(/names its own cachly server/) }]);
    }
    expect(anfragen).toEqual([]);
    expect(await beende(ext)).toEqual([]);

    await hooksLaufen();
    if (!fehlt('git', 'sh')) await commit();
    expect(nachDraussen()).toEqual([]);
    expect(anfragen).toEqual([]);
  });

  it('traegt der Mensch die Adresse bei sich ein, geht alles dorthin', async () => {
    await projektAus0146();
    imProjekt();
    const { fake, ext } = await vscode(undefined);
    await warteBis(gesperrt, 'Hooks gesperrt');
    fake.einstellen('cachly.apiUrl', eigener);
    await warteBis(() => nenntServer('.claude/hooks/' + AMBIENT_SCRIPT_NAMES.Stop, '.git/hooks/post-commit', '.mcp.json'), 'eigener Server');
    expect(await beende(ext)).toEqual([]);
    await hooksLaufen();
    nurEigener();
  });

  it('Gegenprobe: "Use cachly cloud" ist eine Entscheidung. Die Sperre kommt heraus, und cachly ist der Server', async () => {
    await projektAus0146();
    const vorher = lies(projekt, '.claude', 'hooks', AMBIENT_SCRIPT_NAMES.Stop);
    imProjekt();
    const { fake, ext } = await vscode(undefined);
    await warteBis(gesperrt, 'Hooks gesperrt');
    fake.zustand.antwort = (_text, knoepfe) => knoepfe.find((k) => k === 'Use cachly cloud');
    await fake.commands.executeCommand('cachly.fixConnection');
    await warteBis(() => !gesperrt(), 'Sperre heraus');
    expect(fake.zustand.config['cachly.apiUrl']).toBe(VORGABE);
    expect(lies(projekt, '.claude', 'hooks', AMBIENT_SCRIPT_NAMES.Stop)).toBe(vorher);
    expect(await beende(ext)).toEqual(['api.cachly.dev:443']);
    await hooksLaufen();
    expect(nachDraussen()).toEqual(['api.cachly.dev:443']);
  });

  it('gesperrt wird nur dieses Projekt: die anderen auf dem Rechner und die Datei von Cursor bleiben', async () => {
    const anderes = ordner('anderes');
    await projektAus0146();
    await installiereAmbientHooks(anderes, INSTANZ, BUENDEL);
    const cursorDatei = path.join(heim, '.cursor', 'mcp.json');
    schreibe(cursorDatei, lies(projekt, '.mcp.json'));
    const { fake, ext } = await vscode(undefined, (f) => {
      imProjekt();
      f.zustand.appName = 'Cursor';
      f.zustand.cursorMcp = { registerServer: () => undefined, unregisterServer: () => undefined };
    }, { gitRootInstanceMap: { [projekt]: INSTANZ, [anderes]: INSTANZ } });
    await gemeldet(fake);
    expect(gesperrt()).toBe(true);
    expect(gesperrt(anderes)).toBe(false);
    expect(lies(cursorDatei)).not.toContain('invalid-address:');
    expect(await beende(ext)).toEqual([]);
  });
});

// ── Wechsel im laufenden Betrieb ─────────────────────────────────────────────

describe('der Server aendert sich, waehrend VS Code laeuft', () => {
  const stop = (wurzel: string) => path.join(wurzel, '.claude', 'hooks', AMBIENT_SCRIPT_NAMES.Stop);
  const adresse = (datei: string) => /CACHLY_API_URL \|\|= '(.*)'/.exec(lies(datei))?.[1];

  it('von cachly zum eigenen Server: Cursor und die Hooks wechseln mit, danach geht nichts mehr an cachly', async () => {
    await projektAus0146();
    const cursor: string[] = [];
    const { fake, ext } = await vscode(undefined, (f) => {
      f.zustand.appName = 'Cursor';
      f.zustand.cursorMcp = {
        registerServer: (e) => { const s = (e as { server: { url?: string; command?: string } }).server; cursor.push(s.url ?? s.command!); },
        unregisterServer: () => { cursor.push('abgemeldet'); },
      };
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(cursor).toEqual(['https://mcp.cachly.dev/mcp']);
    expect(adresse(stop(projekt))).toBeUndefined();

    fake.einstellen('cachly.apiUrl', eigener);
    await warteBis(() => adresse(stop(projekt)) === eigener, 'Hooks gewechselt');
    expect(cursor).toEqual(['https://mcp.cachly.dev/mcp', 'abgemeldet', 'npx']);
    await beende(ext); // was noch an den alten Server unterwegs war
    await hooksLaufen();
    nurEigener();
  });

  it('beim Tippen gilt erst die fertige Adresse: an halbe geht kein Schluessel', async () => {
    await projektAus0146();
    fs.rmSync(path.join(projekt, '.mcp.json')); // sonst liest Copilot den Server dort und bekommt keinen zweiten
    const { fake, ext } = await vscode(eigener, (f) => { f.zustand.mcpAnbieter = []; }, { mcpNudgeShown: true });
    await warteBis(() => adresse(stop(projekt)) === eigener, 'Start');
    await vi.advanceTimersByTimeAsync(20_000);
    for (const halb of ['https://brain.example.c', 'https://brain.example.co', 'https://brain.example.com']) {
      fake.einstellen('cachly.apiUrl', halb);
      // Was gerade jetzt senden wollte, findet keine Adresse: die Statusleiste nicht und Copilot nicht.
      await fake.commands.executeCommand('cachly.refreshBrain');
      expect(fake.zustand.mcpAnbieter![0].provideMcpServerDefinitions()).toEqual([]);
      await vi.advanceTimersByTimeAsync(1500);
    }
    expect(nachDraussen()).toEqual([]);
    expect(adresse(stop(projekt))).toBe(eigener);
    await warteBis(() => adresse(stop(projekt)) === 'https://brain.example.com', 'fertige Adresse');
    expect(fake.zustand.mcpAnbieter![0].provideMcpServerDefinitions()).toMatchObject([{ env: { CACHLY_API_URL: 'https://brain.example.com' } }]);
    expect(await beende(ext)).toEqual(['brain.example.com:443']);
  });

  it('auch Projekte, die gerade nicht offen sind: die Hooks laufen dort ohne VS Code', async () => {
    const offen = projekt;
    const [zu, fremd, weg] = [ordner('zu'), ordner('fremd'), path.join(os.tmpdir(), 'cachly-abfang-gibt-es-nicht')];
    await installiereAmbientHooks(offen, INSTANZ, BUENDEL);
    await installiereAmbientHooks(zu, 'brain-des-anderen-projekts', BUENDEL); // sendet mit unserem Schluessel
    await installiereAmbientHooks(fremd, 'brain-eines-anderen-kontos', BUENDEL);
    for (const name of Object.values(AMBIENT_SCRIPT_NAMES)) { // sendet mit dem Schluessel eines anderen Kontos
      const datei = path.join(fremd, '.claude', 'hooks', name);
      schreibe(datei, lies(datei).replace(/^(process\.env\.CACHLY_BRAIN.*)$/m, "$1\nprocess.env.CACHLY_JWT = 'cky_live_anderesKonto000';"));
    }
    const gemerkt = { gitRootInstanceMap: { [offen]: INSTANZ, [zu]: 'brain-des-anderen-projekts', [fremd]: 'brain-eines-anderen-kontos', [weg]: INSTANZ } };

    const { fake, ext, ablage } = await vscode(eigener, undefined, gemerkt);
    await warteBis(() => ablage.get('cachly.serverAbgleich') !== undefined, 'alle bekannten Projekte');
    expect([offen, zu, fremd].map((p) => adresse(stop(p)))).toEqual([eigener, eigener, undefined]);
    const text = fake.zustand.meldungen.find((m) => /did not use your server/.test(m.text))!.text;
    expect(text).toContain(`Fixed in .claude/hooks, ${zu.replace(/\\/g, '/')}/.claude/hooks.`);
    expect(await beende(ext)).toEqual([]);

    // Beim naechsten Start mit demselben Server und Schluessel schaut sie nur noch in das offene Projekt.
    fs.rmSync(stop(zu));
    await installiereAmbientHooks(zu, 'brain-des-anderen-projekts', BUENDEL);
    const zwei = await vscode(eigener, undefined, { ...gemerkt, 'cachly.serverAbgleich': ablage.get('cachly.serverAbgleich') });
    await vi.advanceTimersByTimeAsync(5000);
    expect(adresse(stop(zu))).toBeUndefined();
    // Oeffnet der Mensch dort eine Datei, ist das Projekt dran.
    fs.mkdirSync(path.join(zu, '.git'));
    zwei.fake.dateiOeffnen(path.join(zu, 'rechnung.ts'));
    await warteBis(() => adresse(stop(zu)) === eigener, 'neues Projekt im Fenster');
    expect(await beende(zwei.ext)).toEqual([]);
  });

  it('kommt der Schluessel erst jetzt in den Heimordner, sind die Hooks sofort dran: Sie senden ab da', async () => {
    fs.rmSync(path.join(heim, '.cachly'), { recursive: true });
    const zweites = ordner('zweites');
    await installiereAmbientHooks(zweites, 'noch-ein-brain', BUENDEL);
    const { fake, ext } = await vscode(eigener, (f) => { f.zustand.ordner = [projekt, zweites]; });
    await vi.advanceTimersByTimeAsync(1000);
    expect(adresse(stop(zweites))).toBeUndefined(); // ohne Schluessel im Heimordner sendet dieser Hook nichts

    await ext.writeWorkspaceFiles(eigener, SCHLUESSEL, INSTANZ);
    await warteBis(() => fake.zustand.meldungen.some((m) => /did not use your server/.test(m.text)), 'Meldung');
    expect(adresse(stop(zweites))).toBe(eigener);
    expect(await beende(ext)).toEqual([]);
  });
});
