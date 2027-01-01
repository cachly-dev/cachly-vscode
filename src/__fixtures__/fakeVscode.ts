// Ein Ersatz fuer das Modul `vscode`, gerade genug, damit extension.ts im Test
// laeuft. Er legt nichts in VS Code ab, sondern in `zustand`, den der Test liest.
// Dateizugriffe gehen auf echte (Temp-)Ordner; Netzzugriffe der Erweiterung
// gehen an die Adresse, die der Test in `cachly.apiUrl` einstellt (eine
// Attrappe auf 127.0.0.1, nie die Produktion).

import * as fs from 'fs';
import * as path from 'path';
import { heimordner } from './fakeOs';

export interface Meldung {
  art: 'info' | 'warn' | 'error';
  text: string;
  knoepfe: string[];
}

export interface Statuseintrag {
  text: string;
  tooltip?: string;
  command?: string;
  sichtbar: boolean;
  entsorgt: boolean;
}

// Die Adresse der API, solange kein Test eine eigene gesetzt hat: auf dem eigenen
// Rechner, dort hoert niemand. Ohne sie nahm die Erweiterung aus dem vorigen Test,
// die nach zuruecksetzen() noch arbeitete, die Produktion (14.12.2026).
const OHNE_GEGENSTELLE = 'http://127.0.0.1:9';

function frischerZustand() {
  return {
  isTrusted: true,
  appName: 'Visual Studio Code',
  ordner: [] as string[],
  /** Eine geoeffnete `*.code-workspace` (workspace.workspaceFile). */
  arbeitsbereichDatei: undefined as string | undefined,
  /** Container, WSL oder SSH (env.remoteName), z. B. 'dev-container'. */
  remoteName: undefined as string | undefined,
  aktiveDatei: undefined as string | undefined,
  /** Markierter Text in der aktiven Datei. */
  auswahl: '',
  /** Was der Mensch in ein Eingabefeld tippt (window.showInputBox), bekommt den vorgeschlagenen Wert. */
  eingabe: (_wert: string | undefined): string | undefined => undefined,
  config: { 'cachly.apiUrl': OHNE_GEGENSTELLE } as Record<string, unknown>,
  /** Einstellungen des Arbeitsbereichs (Stufe workspace, `.vscode/settings.json`), Schluessel `abschnitt.name`. */
  arbeitsbereichConfig: {} as Record<string, unknown>,
  /** Telemetrie des Editors (telemetry.telemetryLevel); umschalten mit editorTelemetrie(). */
  telemetrieEditor: true,
  telemetrieHoerer: new Set<(an: boolean) => void>(),
  /** Einstellungen je Ordner (Stufe workspaceFolder), Schluessel: Ordnerpfad, dann `abschnitt.name`. */
  ordnerConfig: {} as Record<string, Record<string, unknown>>,
  meldungen: [] as Meldung[],
  /** Zeilen im Ausgabekanal "Cachly Brain" (window.createOutputChannel). */
  ausgabe: [] as string[],
  /** Antwort auf eine Meldung mit Knoepfen: Funktion (Text, Knoepfe) -> Knopf oder undefined. */
  antwort: (_text: string, _knoepfe: string[]): string | undefined => undefined,
  statusEintraege: [] as Statuseintrag[],
  /** Kurze Meldungen in der Statusleiste (window.setStatusBarMessage), in der Reihenfolge ihres Erscheinens. */
  statusMeldungen: [] as string[],
  /** Webview-Fenster (window.createWebviewPanel), auch geschlossene. */
  panels: [] as Panel[],
  befehle: new Map<string, (...a: unknown[]) => unknown>(),
  ausgefuehrt: [] as Array<{ id: string; args: unknown[] }>,
  vertrauenHoerer: new Set<() => void>(),
  ordnerHoerer: new Set<() => void>(),
  configHoerer: new Set<(e: { affectsConfiguration(abschnitt: string): boolean }) => void>(),
  editorHoerer: new Set<(e: { document: { uri: ReturnType<typeof uri>; scheme: string } }) => void>(),
  geoeffnet: [] as string[],
  /** true = der Mensch hat "Cancel" am Fortschritt geklickt (withProgress). */
  fortschrittAbgebrochen: false,
  chatTeilnehmer: [] as string[],
  /** Was der zuletzt angemeldete Teilnehmer im Chat antwortet; siehe frageChat(). */
  chatAntwort: undefined as ((...a: unknown[]) => unknown) | undefined,
  /** Anbieter von CodeLens (languages.registerCodeLensProvider). */
  linsenAnbieter: undefined as { provideCodeLenses(doc: unknown): Promise<Array<{ command?: { title: string; tooltip?: string; command: string } }>> } | undefined,
  /** Hoerer auf geoeffnete Dokumente (workspace.onDidOpenTextDocument). */
  dokumentHoerer: new Set<(doc: unknown) => void>(),
  /** Hoerer auf Aenderungen im Text und an den Fehlern des Compilers; siehe fehlerBehoben(). */
  textHoerer: new Set<(e: unknown) => void>(),
  fehlerHoerer: new Set<(e: unknown) => void>(),
  /** Fehler des Compilers je Datei (languages.getDiagnostics). */
  fehler: new Map<string, unknown[]>(),
  /** Cursors eigene Schnittstelle (vscode.cursor.mcp); undefined = kein Cursor. */
  cursorMcp: undefined as
    | { registerServer: (e: unknown) => void; unregisterServer: (n: string) => void }
    | undefined,
  /** Anbieter von MCP-Servern (vscode.lm); undefined = ein VS Code ohne diese Schnittstelle. */
  mcpAnbieter: undefined as Array<{ provideMcpServerDefinitions(): unknown[] }> | undefined,
  /** Offene Textdokumente (workspace.textDocuments), z. B. eine CLAUDE.md; siehe textDokument(). */
  dokumente: [] as unknown[],
  /** Diagnosen je Datei (languages.createDiagnosticCollection), Schluessel: uri.toString(). */
  diagnosen: new Map<string, Diagnostic[]>(),
  /** Anbieter von Webview-Ansichten in der Seitenleiste; siehe webviewOeffnen(). */
  webviewAnbieter: new Map<string, { resolveWebviewView(v: unknown): void }>(),
  /** Anbieter fuer Schnellkorrekturen (languages.registerCodeActionsProvider). */
  korrekturAnbieter: [] as KorrekturAnbieter[],
  };
}

/** Ein Webview-Fenster. `klicke` schickt eine Nachricht der Seite, `schliesse` ist der Klick auf das Kreuz. */
export interface Panel {
  titel: string;
  webview: { html: string };
  offen: boolean;
  klicke(m: unknown): void;
  schliesse(): void;
}

interface KorrekturAnbieter {
  provideCodeActions(doc: unknown, range: unknown, ctx: { diagnostics: Diagnostic[] }): CodeAction[];
}

type Zustand = ReturnType<typeof frischerZustand>;

/**
 * Jeder Test hat seinen eigenen Zustand, zu erkennen am Heimordner (fakeOs.ts). Die Erweiterung aus dem vorigen Test
 * arbeitet noch, wenn der naechste beginnt, und liest dann weiter ihren eigenen. Am 27.12.2026 las sie den fremden:
 * `appName` "Windsurf", dazu ihr alter, leerer Heimordner. Sie meldete "windsurf-kein-windsurf" in den Windsurf-Test,
 * und die CI wurde rot.
 */
const jeTest = new Map<string | undefined, Zustand>();

function eigener(): Zustand {
  const test = heimordner.getStore();
  const da = jeTest.get(test);
  if (da) return da;
  const neu = frischerZustand();
  jeTest.set(test, neu);
  return neu;
}

export const zustand = new Proxy({} as Zustand, {
  get: (_, name) => Reflect.get(eigener(), name),
  set: (_, name, wert) => Reflect.set(eigener(), name, wert),
});

/** Zu Beginn eines Tests: alles auf Anfang (das Modul bleibt dasselbe, vitest merkt sich die Attrappe). */
export function zuruecksetzen(): void {
  jeTest.set(heimordner.getStore(), frischerZustand());
  version = '1.140.0';
}

const entsorgbar = (fn: () => void = () => undefined) => ({ dispose: fn });
const ereignis = () => () => entsorgbar();

function uri(p: string) {
  return { fsPath: p, path: p.replace(/\\/g, '/'), scheme: 'file', toString: () => `file://${p.replace(/\\/g, '/')}` };
}

export let version = '1.140.0';
/** Fuer Tests, die eine aeltere VS-Code-Fassung brauchen (live binding). */
export function setzeVersion(v: string): void { version = v; }

export const Uri = {
  file: uri,
  parse: (s: string) => ({ fsPath: s, path: s, scheme: 'https', toString: () => s }),
  joinPath: (u: { fsPath: string }, ...teile: string[]) => uri(path.join(u.fsPath, ...teile)),
};

export const FileType = { Unknown: 0, File: 1, Directory: 2, SymbolicLink: 64 };
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 };
export const ViewColumn = { Beside: -2, Active: -1, One: 1 };
export const ProgressLocation = { Notification: 15, Window: 10, SourceControl: 1 };
export const DiagnosticSeverity = { Error: 0, Warning: 1, Information: 2, Hint: 3 };
export class ThemeColor { constructor(public id: string) {} }
export class MarkdownString { constructor(public value = '') {} }
export class Range { constructor(public a?: unknown, public b?: unknown, public c?: unknown, public d?: unknown) {} }
export class CodeLens { constructor(public range?: unknown, public command?: unknown) {} }
export class Diagnostic {
  source?: string;
  code?: unknown;
  constructor(public range: unknown, public message: string, public severity: number) {}
}
export const CodeActionKind = { QuickFix: 'quickfix' };
export class CodeAction {
  diagnostics?: Diagnostic[];
  command?: { command: string; title: string; arguments?: unknown[] };
  edit?: WorkspaceEdit;
  isPreferred?: boolean;
  constructor(public title: string, public kind?: unknown) {}
}
export class WorkspaceEdit {
  ersetzungen: Array<{ uri: unknown; range: unknown; text: string }> = [];
  replace(u: unknown, range: unknown, text: string) { this.ersetzungen.push({ uri: u, range, text }); }
}

/** Ein offenes Textdokument mit dem echten Inhalt der Datei (fuer den Regel-Pruefer). */
export function textDokument(p: string) {
  const text = fs.readFileSync(p, 'utf8');
  const zeilen = text.split('\n');
  return {
    uri: uri(p),
    fileName: p,
    getText: () => text,
    lineAt: (n: number) => ({ text: zeilen[n] ?? '', range: new Range(n, 0, n, (zeilen[n] ?? '').length) }),
  };
}

class FakeEventEmitter<T> {
  private hoerer: Array<(e: T) => void> = [];
  event = (l: (e: T) => void) => { this.hoerer.push(l); return entsorgbar(); };
  fire(e: T) { for (const l of this.hoerer) l(e); }
  dispose() { this.hoerer = []; }
}
export { FakeEventEmitter as EventEmitter };

function konfiguration(abschnitt?: string, bereich?: { fsPath: string }) {
  const voll = (k: string) => (abschnitt ? `${abschnitt}.${k}` : k);
  const ordnerWerte = () => (bereich ? zustand.ordnerConfig[bereich.fsPath] : undefined);
  return {
    get<T>(k: string, standard?: T): T | undefined {
      const v = ordnerWerte()?.[voll(k)] ?? zustand.arbeitsbereichConfig[voll(k)] ?? zustand.config[voll(k)];
      return (v === undefined ? standard : v) as T | undefined;
    },
    has: (k: string) => zustand.config[voll(k)] !== undefined,
    inspect: (k: string) => ({
      key: voll(k),
      globalValue: zustand.config[voll(k)],
      workspaceValue: zustand.arbeitsbereichConfig[voll(k)],
      workspaceFolderValue: ordnerWerte()?.[voll(k)],
    }),
    async update(k: string, wert: unknown, ziel?: number) {
      const o = ordnerWerte();
      if (bereich && ziel === ConfigurationTarget.WorkspaceFolder && o) {
        if (wert === undefined) delete o[voll(k)];
        else o[voll(k)] = wert;
        return;
      }
      if (wert === undefined) delete zustand.config[voll(k)];
      else zustand.config[voll(k)] = wert;
    },
  };
}

export const workspace = {
  get isTrusted() { return zustand.isTrusted; },
  onDidGrantWorkspaceTrust(l: () => void) {
    zustand.vertrauenHoerer.add(l);
    return entsorgbar(() => zustand.vertrauenHoerer.delete(l));
  },
  get workspaceFolders() {
    return zustand.ordner.length
      ? zustand.ordner.map((p, index) => ({ uri: uri(p), name: path.basename(p), index }))
      : undefined;
  },
  get workspaceFile() { return zustand.arbeitsbereichDatei ? uri(zustand.arbeitsbereichDatei) : undefined; },
  onDidChangeWorkspaceFolders(l: () => void) {
    zustand.ordnerHoerer.add(l);
    return entsorgbar(() => zustand.ordnerHoerer.delete(l));
  },
  getWorkspaceFolder(u: { fsPath: string }) {
    const p = zustand.ordner.find((o) => u.fsPath === o || u.fsPath.startsWith(o + path.sep));
    return p ? { uri: uri(p), name: path.basename(p), index: 0 } : undefined;
  },
  getConfiguration: konfiguration,
  // Wie VS Code: eine Zeichenkette bleibt, eine Uri wird zum Pfad relativ zu ihrem Ordner.
  asRelativePath: (p: string | { fsPath: string }) => {
    if (typeof p === 'string') return p;
    const o = zustand.ordner.find((d) => p.fsPath === d || p.fsPath.startsWith(d + path.sep));
    return o ? path.relative(o, p.fsPath).replace(/\\/g, '/') : p.fsPath;
  },
  get textDocuments() { return zustand.dokumente; },
  openTextDocument: async (u: { fsPath: string }) => textDokument(u.fsPath),
  findFiles: async () => [] as unknown[],
  onDidChangeConfiguration(l: (e: { affectsConfiguration(abschnitt: string): boolean }) => void) {
    zustand.configHoerer.add(l);
    return entsorgbar(() => zustand.configHoerer.delete(l));
  },
  onDidChangeTextDocument(l: (e: unknown) => void) {
    zustand.textHoerer.add(l);
    return entsorgbar(() => zustand.textHoerer.delete(l));
  },
  onDidOpenTextDocument(l: (doc: unknown) => void) {
    zustand.dokumentHoerer.add(l);
    return entsorgbar(() => zustand.dokumentHoerer.delete(l));
  },
  fs: {
    async readFile(u: { fsPath: string }) { return new Uint8Array(await fs.promises.readFile(u.fsPath)); },
    async writeFile(u: { fsPath: string }, inhalt: Uint8Array) {
      await fs.promises.mkdir(path.dirname(u.fsPath), { recursive: true });
      await fs.promises.writeFile(u.fsPath, inhalt);
    },
    async createDirectory(u: { fsPath: string }) { await fs.promises.mkdir(u.fsPath, { recursive: true }); },
    async stat(u: { fsPath: string }) {
      const st = await fs.promises.stat(u.fsPath);
      return { type: st.isDirectory() ? 2 : 1, size: st.size, mtime: st.mtimeMs, ctime: st.ctimeMs };
    },
  },
};

function meldung(art: Meldung['art']) {
  return async (text: string, ...knoepfe: unknown[]) => {
    const namen = knoepfe.filter((k): k is string => typeof k === 'string');
    zustand.meldungen.push({ art, text, knoepfe: namen });
    return namen.length ? zustand.antwort(text, namen) : undefined;
  };
}

export const window = {
  showInformationMessage: meldung('info'),
  showWarningMessage: meldung('warn'),
  showErrorMessage: meldung('error'),
  showInputBox: async (o?: { value?: string }) => zustand.eingabe(o?.value),
  showQuickPick: async () => undefined,
  setStatusBarMessage: (text: string) => { zustand.statusMeldungen.push(text); return entsorgbar(); },
  withProgress: async (_o: unknown, aufgabe: (p: { report(): void }, t: { readonly isCancellationRequested: boolean }) => Promise<unknown>) =>
    aufgabe({ report: () => undefined }, { get isCancellationRequested() { return zustand.fortschrittAbgebrochen; } }),
  createWebviewPanel(_art: string, titel: string) {
    const nachrichten: Array<(m: unknown) => void> = [];
    const ende: Array<() => void> = [];
    const schliesse = () => { if (panel.offen) { panel.offen = false; for (const l of ende) l(); } };
    const panel: Panel = {
      titel, webview: { html: '' }, offen: true, schliesse,
      klicke: (m) => { for (const l of nachrichten) l(m); },
    };
    zustand.panels.push(panel);
    return {
      get title() { return panel.titel; },
      set title(t: string) { panel.titel = t; },
      webview: Object.assign(panel.webview, { onDidReceiveMessage: (l: (m: unknown) => void) => { nachrichten.push(l); return entsorgbar(); } }),
      onDidDispose: (l: () => void) => { ende.push(l); return entsorgbar(); },
      reveal: () => undefined,
      dispose: schliesse,
    };
  },
  registerWebviewViewProvider(id: string, anbieter: { resolveWebviewView(v: unknown): void }) {
    zustand.webviewAnbieter.set(id, anbieter);
    return entsorgbar(() => zustand.webviewAnbieter.delete(id));
  },
  async showTextDocument(u: { fsPath: string }) {
    await fs.promises.access(u.fsPath);
    zustand.aktiveDatei = u.fsPath;
  },
  createOutputChannel: () => ({ appendLine: (zeile: string) => { zustand.ausgabe.push(zeile); }, show: () => undefined, dispose: () => undefined }),
  createStatusBarItem(): Statuseintrag & { show(): void; hide(): void; dispose(): void } {
    const e: Statuseintrag = { text: '', sichtbar: false, entsorgt: false };
    zustand.statusEintraege.push(e);
    return Object.assign(e, {
      show() { e.sichtbar = true; },
      hide() { e.sichtbar = false; },
      dispose() { e.entsorgt = true; e.sichtbar = false; },
    });
  },
  get activeTextEditor() {
    const { aktiveDatei: p, auswahl } = zustand;
    return p ? { document: { uri: uri(p), scheme: 'file', fileName: p, getText: () => auswahl }, selection: { isEmpty: !auswahl } } : undefined;
  },
  onDidChangeActiveTextEditor(l: (e: { document: { uri: ReturnType<typeof uri>; scheme: string } }) => void) {
    zustand.editorHoerer.add(l);
    return entsorgbar(() => zustand.editorHoerer.delete(l));
  },
};

export const commands = {
  registerCommand(id: string, fn: (...a: unknown[]) => unknown) {
    // Wie VS Code: ein zweites registerCommand mit derselben Kennung wirft.
    if (zustand.befehle.has(id)) throw new Error(`command '${id}' already exists`);
    zustand.befehle.set(id, fn);
    return entsorgbar(() => zustand.befehle.delete(id));
  },
  async executeCommand(id: string, ...args: unknown[]) {
    zustand.ausgefuehrt.push({ id, args });
    return zustand.befehle.get(id)?.(...args);
  },
};

export const languages = {
  registerCodeLensProvider(_auswahl: unknown, anbieter: NonNullable<Zustand['linsenAnbieter']>) {
    zustand.linsenAnbieter = anbieter;
    return entsorgbar();
  },
  onDidChangeDiagnostics(l: (e: unknown) => void) {
    zustand.fehlerHoerer.add(l);
    return entsorgbar(() => zustand.fehlerHoerer.delete(l));
  },
  getDiagnostics: (u: { toString(): string }) => zustand.fehler.get(u.toString()) ?? [],
  createDiagnosticCollection: () => ({
    set: (u: { toString(): string }, d: Diagnostic[]) => { zustand.diagnosen.set(u.toString(), d); },
    delete: (u: { toString(): string }) => { zustand.diagnosen.delete(u.toString()); },
    dispose: () => undefined,
  }),
  registerCodeActionsProvider(_auswahl: unknown, anbieter: KorrekturAnbieter) {
    zustand.korrekturAnbieter.push(anbieter);
    return entsorgbar(() => { zustand.korrekturAnbieter = zustand.korrekturAnbieter.filter((a) => a !== anbieter); });
  },
};

export const extensions = { getExtension: () => ({ packageJSON: { version: '0.0.0-test' } }) };
export const authentication = { getSession: async () => undefined };
export const chat = {
  createChatParticipant(id: string, antworte?: (...a: unknown[]) => unknown) {
    zustand.chatTeilnehmer.push(id);
    zustand.chatAntwort = antworte;
    return entsorgbar(() => { zustand.chatTeilnehmer = zustand.chatTeilnehmer.filter((i) => i !== id); });
  },
};

export const cursor = {
  get mcp() { return zustand.cursorMcp; },
};

export const lm = {
  get registerMcpServerDefinitionProvider() {
    const anbieter = zustand.mcpAnbieter;
    return anbieter && ((_id: string, a: (typeof anbieter)[number]) => { anbieter.push(a); return entsorgbar(); });
  },
};
export class McpHttpServerDefinition {
  constructor(public label: string, public uri: { toString(): string }, public headers: Record<string, string> = {}, public version?: string) {}
}
export class McpStdioServerDefinition {
  constructor(
    public label: string, public command: string, public args: string[] = [], public env: Record<string, string> = {}, public version?: string,
  ) {}
}

export const env = {
  get appName() { return zustand.appName; },
  get remoteName() { return zustand.remoteName; },
  get isTelemetryEnabled() { return zustand.telemetrieEditor; },
  onDidChangeTelemetryEnabled(l: (an: boolean) => void) {
    zustand.telemetrieHoerer.add(l);
    return entsorgbar(() => zustand.telemetrieHoerer.delete(l));
  },
  openExternal: async (u: { toString(): string }) => { zustand.geoeffnet.push(u.toString()); return true; },
  clipboard: { writeText: async () => undefined },
  machineId: 'test',
  sessionId: 'test',
};

/** Wie VS Code, wenn eine Webview-Ansicht sichtbar wird. `klicke` schickt eine Nachricht der Seite. */
export function webviewOeffnen(id: string) {
  const hoerer: Array<(m: unknown) => void> = [];
  const webview = { html: '', options: {}, onDidReceiveMessage: (l: (m: unknown) => void) => { hoerer.push(l); return entsorgbar(); } };
  const ansicht = { webview, onDidDispose: ereignis(), title: undefined as string | undefined };
  zustand.webviewAnbieter.get(id)!.resolveWebviewView(ansicht);
  return { webview, titel: () => ansicht.title, klicke: (m: unknown) => { for (const l of hoerer) l(m); } };
}

/** Wie VS Code, wenn der Mensch `@cachly …` in den Chat schreibt. Ergebnis: der Text der Antwort. */
export async function frageChat(prompt: string, command?: string): Promise<string> {
  let text = '';
  await zustand.chatAntwort?.({ prompt, command }, {}, { markdown: (t: string) => { text += t; }, button: () => undefined }, {});
  return text;
}

/** Wie VS Code, wenn der Mensch auf "Trust" klickt. */
export function vertrauenGewaehren(): void {
  zustand.isTrusted = true;
  for (const l of [...zustand.vertrauenHoerer]) l();
}

/** Wie VS Code, wenn der Mensch `telemetry.telemetryLevel` umstellt. */
export function editorTelemetrie(an: boolean): void {
  zustand.telemetrieEditor = an;
  for (const l of [...zustand.telemetrieHoerer]) l(an);
}

/** Wie VS Code, wenn der Mensch eine Einstellung aendert; undefined = wieder die Vorgabe. */
export function einstellen(schluessel: string, wert: unknown): void {
  if (wert === undefined) delete zustand.config[schluessel];
  else zustand.config[schluessel] = wert;
  const affectsConfiguration = (a: string) => schluessel === a || schluessel.startsWith(`${a}.`);
  for (const l of [...zustand.configHoerer]) l({ affectsConfiguration });
}

/** Wie VS Code, wenn der Mensch eine Datei oeffnet. */
export function dateiOeffnen(p: string): void {
  zustand.aktiveDatei = p;
  for (const l of [...zustand.editorHoerer]) l({ document: { uri: uri(p), scheme: 'file' } });
}

/** Wie VS Code, wenn ein Fehler des Compilers erscheint und nach einer Aenderung im Text wieder verschwindet. */
export async function fehlerBehoben(p: string, meldung: string, dazwischen: () => Promise<void>): Promise<void> {
  const u = uri(p);
  const melde = (liste: unknown[]) => {
    zustand.fehler.set(u.toString(), liste);
    for (const l of [...zustand.fehlerHoerer]) l({ uris: [u] });
  };
  melde([{ message: meldung, severity: DiagnosticSeverity.Error, code: 'TS2345', source: 'ts' }]);
  await dazwischen();
  for (const l of [...zustand.textHoerer]) l({ document: { uri: u, fileName: p }, contentChanges: [] });
  melde([]);
}

/** Wie VS Code, wenn der Mensch einen Ordner oeffnet. */
export function ordnerOeffnen(p: string): void {
  zustand.ordner = [...zustand.ordner, p];
  for (const l of [...zustand.ordnerHoerer]) l();
}
