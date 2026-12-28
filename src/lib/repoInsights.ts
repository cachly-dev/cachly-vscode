// "Repo Insights": was die letzten 30 Commits schon verraten (27.12.2026).
//
// Wer die Erweiterung installierte, sah bis zur Anmeldung nichts, was mit seinem Projekt zu
// tun hat. Jetzt liest sie beim ersten Start in einem Git-Projekt die letzten 30 Commits und
// zeigt einmal, welche Dateien immer wieder repariert wurden.
//
// Regeln:
//   - Nur auf diesem Rechner. `git log` ohne Netz: Auch ein Teil-Klon darf nichts nachladen
//     (GIT_NO_LAZY_FETCH ab Git 2.44, davor protocol.allow=never).
//   - Hoechstens FRIST_MS. Danach bricht git ab, und es passiert nichts.
//   - Namen von Autoren werden nicht gelesen.
//   - Es geht nichts hinaus, bis der Mensch auf den Knopf klickt. Dann gehen genau die Texte
//     hinaus, die alsLektionen() liefert, und die Karte zeigt sie vorher.
//
// Rein, ohne `vscode`. Die Karte steht in repoInsightsKarte.ts, die Anbindung in
// repoInsightsAnsicht.ts. Dieselbe Karte zeigt auch den Repo X-Ray ueber 100 Commits (xray.ts).

import { execFile } from 'child_process';
import { scanRuleFileText } from './ruleAudit';

export const COMMITS = 30;
/** Bleibt mit dem Start von git unter den verlangten 3 Sekunden. */
export const FRIST_MS = 2500;
/** So viele Stellen zeigt die Karte. */
export const STELLEN = 3;
/** Ab so vielen Dateien sagt ein Commit nichts ueber eine Stelle: Formatierung, Umzug, Import. */
const GROSSER_COMMIT = 40;

export interface Commit { sha: string; datum: string; betreff: string; dateien: string[] }

export interface Stelle {
  /** Relativ zum geoeffneten Ordner, mit `/`. */
  datei: string;
  /** Fix-Commits, die diese Datei anfassen, neueste zuerst. */
  fixe: Commit[];
  /** Alle Commits, die sie anfassen. */
  aenderungen: number;
  /** Nur im X-Ray: andere Dateien mit genau denselben Fixes. */
  mit?: string[];
}

export interface RepoInsights {
  /**
   * fehlerstellen: Dateien mit mindestens zwei Fixes.
   * fixe: keine Datei zweimal repariert, aber es gab Fixes.
   * aenderungen: keine Fixes, aber Dateien, die in mindestens drei Commits stecken.
   */
  art: 'fehlerstellen' | 'fixe' | 'aenderungen';
  stellen: Stelle[];
  /** Nur bei `fixe`: die neuesten Fix-Commits. */
  fixe: Commit[];
  commits: number;
  fixCommits: number;
  konventionen: string[];
  /** Nur im X-Ray: welche der gelesenen Commits nicht zaehlen. */
  hinweis?: string;
}

// ── Git lesen ────────────────────────────────────────────────────────────────

const SATZ = '\x1e';
const FELD = '\x1f';

export function gitArgumente(): string[] {
  return [
    '-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', '-c', 'log.showSignature=false', '-c', 'protocol.allow=never',
    '--no-pager', 'log', '-n', String(COMMITS), '--no-merges', '--no-renames', '--date=short', '--name-only', '--relative',
    '--pretty=format:%x1e%H%x1f%ad%x1f%s', '--', '.',
  ];
}

/** Ohne GIT_DIR und Verwandte: Aus einem Git-Hook gestartet, zeigten sie auf ein anderes Repo. */
export function gitUmgebung(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const rest = Object.fromEntries(Object.entries(env).filter(([k]) => !/^GIT_/i.test(k)));
  return { ...rest, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
}

/** Die Ausgabe von `git log`, oder undefined: kein Repo, kein Commit, kein git, Frist gerissen. */
export function leseGitLog(ordner: string, programm = 'git', frist = FRIST_MS): Promise<string | undefined> {
  return new Promise((fertig) => {
    execFile(programm, gitArgumente(), {
      cwd: ordner, env: gitUmgebung(process.env), timeout: frist, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024, windowsHide: true,
    }, (fehler, ausgabe) => fertig(fehler ? undefined : ausgabe));
  });
}

export function leseCommits(ausgabe: string): Commit[] {
  return ausgabe.split(SATZ).slice(1).map((satz) => {
    const [kopf = '', ...zeilen] = satz.split('\n');
    const [sha = '', datum = '', ...betreff] = kopf.split(FELD);
    // git setzt Namen mit Steuerzeichen in Anfuehrungszeichen. Die gibt es fast nie, sie fallen weg.
    return { sha, datum, betreff: betreff.join(' ').trim(), dateien: zeilen.filter((z) => z && !z.startsWith('"')) };
  });
}

// ── Auswerten ────────────────────────────────────────────────────────────────

/**
 * Ist das ein Fix? Dieselbe Regel, nach der brain_from_git und `demo` Commits einteilen
 * (sdk/mcp/src/commit-art.ts, classifyCommit). repoInsights.test.ts haelt beide gleich.
 */
export function istFix(betreff: string): boolean {
  return /\b(fix|fixed|fixes|bug|hotfix|patch|revert|resolve|closes? #\d+)\b/.test(betreff.toLowerCase());
}

/** Dateien, die ein Fix nur begleitet: Tests, Texte, Erzeugtes, Versionslisten. */
export const BEGLEITER = [
  /(^|\/)(node_modules|vendor|dist|build|out|coverage|generated|__snapshots__|__generated__)\//i,
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|composer\.lock|go\.sum|package\.json)$/i,
  /\.(lock|md|mdx|rst|txt|snap|map|svg|png|jpe?g|gif|ico|webp|pdf|woff2?|min\.js|min\.css)$/i,
];
export const TEST = /(^|\/)(tests?|__tests__|specs?|e2e|testdata|fixtures|__fixtures__)\/|[._-](test|spec)\.[^/]+$|(^|\/)test_[^/]+$|_test\.[^/]+$|(Test|Tests|Spec)\.(java|kt|cs|swift|scala|php)$/;

const zaehlt = (datei: string) => !TEST.test(datei) && !BEGLEITER.some((m) => m.test(datei));

/** Steht ein Schluessel oder eine Anweisung an KI-Werkzeuge im Betreff? Dann gehoert er in keine Lektion. */
const verdaechtig = (betreff: string) => scanRuleFileText(betreff).length > 0;

const CONVENTIONAL = /^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([^)]+\))?!?: /;
const TICKET = /\b[A-Z][A-Z0-9]+-\d+\b/;

/** Nur, was die Mehrheit der Commits zeigt. Aus weniger als fuenf Commits folgt keine Gewohnheit. */
function konventionen(commits: Commit[]): string[] {
  const anteil = (liste: Commit[], pruefe: (c: Commit) => boolean, mindestens: number, schwelle: number) =>
    liste.length >= mindestens && liste.filter(pruefe).length / liste.length >= schwelle;
  const aus: string[] = [];
  if (anteil(commits, (c) => CONVENTIONAL.test(c.betreff), 5, 0.7)) {
    aus.push('Commit messages follow Conventional Commits ("fix(scope): ...").');
  }
  if (anteil(commits, (c) => TICKET.test(c.betreff), 5, 0.6)) aus.push('Commit messages name their ticket ("ABC-123").');
  const codeFixe = commits.filter((c) => istFix(c.betreff) && c.dateien.some(zaehlt));
  if (anteil(codeFixe, (c) => c.dateien.some((d) => TEST.test(d)), 3, 0.6)) aus.push('A fix comes with a test in the same commit.');
  return aus;
}

/** Die Auswertung, oder undefined: Dann gibt es nichts zu zeigen, was jemandem hilft. */
export function werteAus(alle: Commit[]): RepoInsights | undefined {
  const fixCommits = alle.filter((c) => istFix(c.betreff));
  const stellen = new Map<string, Stelle>();
  for (const c of alle) {
    if (c.dateien.length > GROSSER_COMMIT) continue;
    for (const datei of c.dateien.filter(zaehlt)) {
      const s = stellen.get(datei) ?? { datei, fixe: [], aenderungen: 0 };
      s.aenderungen++;
      if (istFix(c.betreff)) s.fixe.push(c);
      stellen.set(datei, s);
    }
  }
  const beste = (passt: (s: Stelle) => boolean) => [...stellen.values()].filter(passt)
    .sort((a, b) => b.fixe.length - a.fixe.length || b.aenderungen - a.aenderungen || a.datei.localeCompare(b.datei))
    .slice(0, STELLEN);
  const basis = { commits: alle.length, fixCommits: fixCommits.length, konventionen: konventionen(alle), fixe: [] as Commit[] };

  const fehlerstellen = beste((s) => s.fixe.length >= 2);
  if (fehlerstellen.length) return { ...basis, art: 'fehlerstellen', stellen: fehlerstellen };
  const fixe = fixCommits.filter((c) => !verdaechtig(c.betreff)).slice(0, STELLEN);
  if (fixe.length) return { ...basis, art: 'fixe', stellen: [], fixe };
  const aenderungen = beste((s) => s.aenderungen >= 3);
  if (aenderungen.length) return { ...basis, art: 'aenderungen', stellen: aenderungen };
  return undefined;
}

/** Liest und wertet aus. Wirft nie. */
export async function leseRepoInsights(ordner: string, programm?: string, frist?: number): Promise<RepoInsights | undefined> {
  const ausgabe = await leseGitLog(ordner, programm, frist);
  return ausgabe === undefined ? undefined : werteAus(leseCommits(ausgabe));
}

// ── Lektionen ────────────────────────────────────────────────────────────────

export const QUELLE = 'vscode-repo-insights';

export interface InsightLektion {
  topic: string;
  outcome: 'success';
  what_worked: string;
  severity: 'major' | 'minor';
  context: string;
  tags: string[];
  file_paths: string[];
  source: typeof QUELLE;
}

/** Woerter mit Bindestrich, Umlaute ohne Punkte: `src/auth/session.ts` wird `src-auth-session-ts`. */
const kennung = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** Bei einem Pfad zaehlt das Ende, bei einem Satz der Anfang. */
const pfadThema = (datei: string) => kennung(datei).slice(-60).replace(/^-+/, '');
const satzThema = (satz: string) => kennung(satz).slice(0, 48).replace(/-+$/, '');

export const beleg = (c: Commit) => `${c.sha.slice(0, 8)}, ${c.datum}`;
const zitat = (c: Commit) => `"${c.betreff}" (${beleg(c)})`;

/** Genau diese Texte gehen nach dem Klick an das Brain. Die Karte zeigt sie vorher. */
export function alsLektionen(i: RepoInsights): InsightLektion[] {
  const lektion = (topic: string, what_worked: string, file_paths: string[], schwer = false): InsightLektion => ({
    topic, what_worked, file_paths, severity: schwer ? 'major' : 'minor', outcome: 'success',
    context: `Read from the last ${i.commits} commits on this computer`, tags: ['git-history'], source: QUELLE,
  });
  const aus = i.stellen.map((s) => {
    const fixe = s.fixe.filter((c) => !verdaechtig(c.betreff)).slice(0, STELLEN);
    return i.art === 'fehlerstellen'
      ? lektion(
        `trouble-spot:${pfadThema(s.datei)}`,
        `${s.datei} was fixed ${s.fixe.length} times in the last ${i.commits} commits.`
        + (fixe.length ? ` Before you change it, read: ${fixe.map(zitat).join('; ')}.` : ' Read those fixes before you change it.'),
        [s.datei, ...(s.mit ?? []).slice(0, 4)], s.fixe.length >= 3,
      )
      : lektion(
        `hotspot:${pfadThema(s.datei)}`,
        `${s.datei} changed in ${s.aenderungen} of the last ${i.commits} commits. Read its recent history before you change it.`, [s.datei],
      );
  });
  for (const c of i.fixe) {
    const dateien = c.dateien.length > GROSSER_COMMIT ? [] : c.dateien.filter(zaehlt).slice(0, 5);
    aus.push(lektion(`fix:${satzThema(c.betreff.replace(CONVENTIONAL, ''))}`, `Fixed before: ${zitat(c)}.${dateien.length ? ` Files: ${dateien.join(', ')}.` : ''}`, dateien));
  }
  if (i.konventionen.length) aus.push(lektion('convention:commits', `Conventions in this repository: ${i.konventionen.join(' ')}`, []));
  return aus;
}
