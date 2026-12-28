// Repo X-Ray: dieselbe Zaehlung wie `npx -y @cachly-dev/mcp-server@latest xray`, eingebaut (28.12.2026).
//
// Welche Dateien dieses Repos wurden in den letzten 100 Commits immer wieder repariert? Der Befehl im Terminal braucht
// Node und laedt beim ersten Mal das Paket. Hier liest die Erweiterung selbst: ohne Schluessel, ohne Netz, und die
// Stellen stehen in der Karte "Repo Insights", wo sie sich oeffnen und speichern lassen.
//
// Die Karte beim ersten Start (lib/repoInsights.ts) liest 30 Commits und zaehlt einfacher. Wer beide Befehle ruft, soll
// aber hier und im Terminal dieselben Zahlen sehen. leseLog, werteAus und istVonHand sind deshalb Handkopien aus
// sdk/mcp/src/xray.ts, wo auch steht, was zaehlt und was nicht; xray.test.ts haelt beide gleich. Eigen ist, dass git hier
// nicht wartet, waehrend der Editor steht, und die Uebersetzung in die Karte.

import { execFile } from 'child_process';
import { closeSync, openSync, readFileSync, readSync } from 'fs';
import { join } from 'path';
import { mehrzahl } from './quittung';
import { BEGLEITER, gitUmgebung, istFix as istReparatur, TEST, type RepoInsights } from './repoInsights';

export const COMMITS = 100;
/** So viele Stellen zeigt die Karte. */
export const STELLEN = 5;
/** Ab so vielen Code-Dateien sagt ein Commit nichts ueber eine Stelle: Umzug, Import, Massenaenderung. */
export const GROSSER_COMMIT = 40;
const FRIST_MS = 10_000;

export interface Fix { sha: string; datum: string; betreff: string; zeilen: number }
export interface Stelle {
  /** Relativ zur Wurzel des Repos, mit dem heutigen Namen. */
  datei: string;
  /** Neueste zuerst. */
  fixe: Fix[];
  /** Alle gezaehlten Commits, die sie anfassen. */
  aenderungen: number;
  /** In den Fixes geaenderte Zeilen dieser Datei (dazu und weg). */
  zeilen: number;
  /** Andere Dateien mit genau denselben Fixes: Kopien und Paare stehen zusammen, nicht je auf einem Platz. */
  mit: string[];
}
export interface Befund {
  /** Gelesene Commits ohne Merges. */
  commits: number;
  /** Davon ausgelassen. */
  ausgelassen: { bots: number; formatierung: number; gross: number };
  fixe: number;
  stellen: Stelle[];
  /** Verschiedene Fix-Commits an den gezeigten Stellen. */
  fixeAnStellen: number;
  /** Nur bei einem Teil-Klon ohne Dateiinhalte: Zeilen sind dann nicht zaehlbar. */
  ohneZeilen: boolean;
}

// ── Git lesen ────────────────────────────────────────────────────────────────

const SATZ = '\x1e';
const FELD = '\x1f';

/** Dieselben Schalter wie im Terminal: nichts nachladen, nichts signieren, keine Rueckfrage. */
const git = (ordner: string, args: string[]): Promise<string> => new Promise((ja, nein) => {
  execFile('git', [
    '-c', 'core.quotePath=false', '-c', 'core.fsmonitor=false', '-c', 'log.showSignature=false', '-c', 'protocol.allow=never', '-c', 'diff.renameLimit=400',
    '--no-pager', ...args,
  ], {
    cwd: ordner, env: gitUmgebung(process.env), encoding: 'utf8', timeout: FRIST_MS, killSignal: 'SIGKILL', maxBuffer: 256 * 1024 * 1024, windowsHide: true,
  }, (fehler, ausgabe) => (fehler ? nein(fehler) : ja(ausgabe)));
});

const FORMAT = `--pretty=format:%x1e%H%x1f%ad%x1f%an%x1f%ae%x1f%s`;

export interface RohCommit {
  sha: string;
  datum: string;
  bot: boolean;
  betreff: string;
  dateien: Array<{ pfad: string; vorher?: string; zeilen: number }>;
}

const BOT = /\[bot\]|\b(?:dependabot|renovate|greenkeeper|snyk-bot|github-actions|pre-commit-ci|semantic-release|allcontributors)\b/i;
/** Ein Betreff kann von jedem stammen: keine Steuerzeichen ins Terminal. */
// eslint-disable-next-line no-control-regex
const ohneSteuerzeichen = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();

/** Zerlegt `git log -z --numstat` (oder --name-only: dann ohne Zeilen). */
export function leseLog(ausgabe: string): RohCommit[] {
  return ausgabe.split(SATZ).slice(1).map((satz) => {
    const ende = satz.search(/[\n\0]/);
    const kopf = (ende < 0 ? satz : satz.slice(0, ende)).split(FELD);
    const [sha = '', datum = '', name = '', mail = ''] = kopf;
    const teile = ende < 0 ? [] : satz.slice(ende + 1).split('\0');
    const dateien: RohCommit['dateien'] = [];
    for (let i = 0; i < teile.length; i++) {
      const t = teile[i]!.replace(/^\n/, '');
      if (!t) continue;
      const m = /^(\d+|-)\t(\d+|-)\t([\s\S]*)$/.exec(t);
      if (!m) { dateien.push({ pfad: t, zeilen: 0 }); continue; }
      const zeilen = (Number(m[1]) || 0) + (Number(m[2]) || 0);
      // Umbenannt: der Pfad ist leer, alter und neuer Name folgen einzeln.
      if (m[3]) dateien.push({ pfad: m[3], zeilen });
      else { dateien.push({ vorher: teile[i + 1] ?? '', pfad: teile[i + 2] ?? '', zeilen }); i += 2; }
    }
    return { sha, datum, bot: BOT.test(name) || BOT.test(mail), betreff: ohneSteuerzeichen(kopf.slice(4).join(' ')), dateien };
  });
}

// ── Auswerten ────────────────────────────────────────────────────────────────

/** Dazu, was in diesem Umfang auffiel: erzeugte Dateien mit der Endung im Namen. */
const ERZEUGT = /\.(gen|generated|pb)\.[^/.]+$/i;
const zaehlt = (datei: string): boolean => !TEST.test(datei) && !ERZEUGT.test(datei) && !BEGLEITER.some((m) => m.test(datei));

/** Aufraeumen ist keine Reparatur, auch wenn "fix" davorsteht ("fix lint", "fix: formatting"). */
const FORMATIERUNG = /\b(?:prettier|eslint|gofmt|rustfmt|format(?:ting|ted)?|lint(?:s|ing|er)?|whitespace|typos?|spelling|code ?style)\b/i;

export function werteAus(alle: RohCommit[], { gibtEs = () => true, ignoriert = new Set<string>(), hoechstens = STELLEN }: {
  gibtEs?: (datei: string) => boolean; ignoriert?: ReadonlySet<string>; hoechstens?: number;
} = {}): Befund {
  const ausgelassen = { bots: 0, formatierung: 0, gross: 0 };
  const stellen = new Map<string, Stelle>();
  /** Alter Name -> heutiger Name. Der Verlauf kommt vom Neuesten zum Aeltesten. */
  const heute = new Map<string, string>();
  let fixe = 0;
  let zeilenGesehen = false;
  for (const c of alle) {
    const dateien = c.dateien.map((d) => {
      const name = heute.get(d.pfad) ?? d.pfad;
      if (d.vorher) heute.set(d.vorher, name);
      zeilenGesehen ||= d.zeilen > 0;
      return { name, zeilen: d.zeilen };
    });
    if (c.bot) { ausgelassen.bots++; continue; }
    if (FORMATIERUNG.test(c.betreff) || ignoriert.has(c.sha)) { ausgelassen.formatierung++; continue; }
    const istFix = istReparatur(c.betreff);
    if (istFix) fixe++;
    const code = dateien.filter((d) => zaehlt(d.name));
    if (code.length > GROSSER_COMMIT) { ausgelassen.gross++; continue; }
    for (const d of code) {
      const s = stellen.get(d.name) ?? { datei: d.name, fixe: [], aenderungen: 0, zeilen: 0, mit: [] };
      s.aenderungen++;
      if (istFix) { s.fixe.push({ sha: c.sha, datum: c.datum, betreff: c.betreff, zeilen: d.zeilen }); s.zeilen += d.zeilen; }
      stellen.set(d.name, s);
    }
  }
  const beste: Stelle[] = [];
  const jeFixe = new Map<string, Stelle>();
  for (const s of [...stellen.values()].filter((x) => x.fixe.length >= 2)
    .sort((a, b) => b.fixe.length - a.fixe.length || b.zeilen - a.zeilen || (a.datei < b.datei ? -1 : 1))) {
    const schluessel = s.fixe.map((f) => f.sha).join();
    const schon = jeFixe.get(schluessel);
    if ((!schon && beste.length >= hoechstens) || !gibtEs(s.datei)) continue;
    if (schon) { schon.mit.push(s.datei); continue; }
    jeFixe.set(schluessel, s);
    beste.push(s);
  }
  return {
    commits: alle.length, ausgelassen, fixe, stellen: beste,
    fixeAnStellen: new Set(beste.flatMap((s) => s.fixe.map((f) => f.sha))).size,
    ohneZeilen: !zeilenGesehen && alle.some((c) => c.dateien.length > 0),
  };
}

export type Xray = { art: 'befund'; wurzel: string; befund: Befund } | { art: 'kein-repo' } | { art: 'keine-commits' };

/** Liest und wertet aus. Wirft nie. */
export async function xray(ordner: string): Promise<Xray> {
  let wurzel: string;
  try { wurzel = (await git(ordner, ['rev-parse', '--show-toplevel'])).trim(); } catch { return { art: 'kein-repo' }; }
  const lies = async (...wie: string[]) =>
    leseLog(await git(wurzel, ['log', '-n', String(COMMITS), '--no-merges', '--date=short', '-z', ...wie, FORMAT]));
  let alle: RohCommit[];
  try { alle = await lies('--numstat', '-M'); } catch {
    // Teil-Klon ohne Dateiinhalte: Namen genuegen fuer die Rangfolge, Zeilen gibt es dann nicht.
    try { alle = await lies('--name-only', '--no-renames'); } catch { return { art: 'keine-commits' }; }
  }
  if (!alle.length) return { art: 'keine-commits' };
  let ignoriert = new Set<string>();
  try { ignoriert = new Set(readFileSync(join(wurzel, '.git-blame-ignore-revs'), 'utf8').match(/^[0-9a-f]{40}\b/gm) ?? []); } catch { /* gibt es selten */ }
  return { art: 'befund', wurzel, befund: werteAus(alle, { gibtEs: (d) => istVonHand(join(wurzel, d)), ignoriert }) };
}

/** Gibt es die Datei noch, und ist sie von Hand geschrieben? Erzeugte sagen es in den ersten Zeilen. */
function istVonHand(pfad: string): boolean {
  try {
    const fd = openSync(pfad, 'r');
    try {
      const puffer = Buffer.alloc(600);
      const n = readSync(fd, puffer, 0, puffer.length, 0);
      return !/@generated|do not edit|auto-?generated|code generated|nicht von hand/i.test(puffer.toString('utf8', 0, n));
    } finally { closeSync(fd); }
  } catch { return false; }
}

// ── Fuer die Karte ───────────────────────────────────────────────────────────

/** "Not counted: 2 bot commits, 1 formatting.", '' wenn alles zaehlt. */
function nichtGezaehlt({ ausgelassen: a }: Befund): string {
  const teile = [
    a.bots && mehrzahl(a.bots, 'bot commit'),
    a.formatierung && `${a.formatierung} formatting`,
    a.gross && `${a.gross} with more than ${GROSSER_COMMIT} code files`,
  ].filter(Boolean);
  return teile.length ? `Not counted: ${teile.join(', ')}.` : '';
}

/** Der Befund in der Form der Karte, oder undefined: Keine Datei wurde zweimal repariert. */
export function alsKarte(b: Befund): RepoInsights | undefined {
  if (!b.stellen.length) return undefined;
  return {
    art: 'fehlerstellen', fixe: [], konventionen: [], commits: b.commits, fixCommits: b.fixe, hinweis: nichtGezaehlt(b),
    stellen: b.stellen.map((s) => ({
      datei: s.datei, aenderungen: s.aenderungen, mit: s.mit,
      fixe: s.fixe.map(({ sha, datum, betreff }) => ({ sha, datum, betreff, dateien: [] })),
    })),
  };
}
