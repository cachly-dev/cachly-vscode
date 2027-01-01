import * as vscode from 'vscode';
import * as https from 'https';
import * as http from 'http';
import * as path from 'path';
import * as fs from 'fs';
import * as os from 'os';
import { spawn } from 'child_process';
import {
  classifyInstanceError,
  DEFAULT_API_URL,
  isValidApiKey,
  isValidInstanceId,
  INSTANZ_ID_MUSTER,
  parseJsonc,
  type BrainStatus,
} from './lib/config';
import {
  bindeCopilotAn, hatCachlyEintrag, liestWurzelMcpJson, nachholenErledigt, verbindungsSatz, type CopilotAnbindung,
} from './lib/copilotMcp';
import { erzeugeCursorAnbindung, type CursorAnbindung } from './lib/cursorMcp';
import { bindeWindsurfAn, windsurfMcpPfad, type WindsurfErgebnis } from './lib/windsurfMcp';
import {
  pruefeSchluesselQuelle, pruefeApiAdresse, starteKeycloakAnmeldung, warteAufKeycloakAnmeldung, uebernimm, brainImKonto,
  erfolgsText, fehlerText, type Post, type Get,
} from './lib/uebernahme';
import { ADRESSE_SCHWELLE, adresseCtaFaellig } from './lib/adresse';
import { HOOK_BUENDEL } from './lib/ambient';
import { anonKopf } from './lib/anonKopf';
import { geraeteFrist } from './lib/geraeteFrist';
import { meldeErstenAufrufEinmal, ERSTER_AUFRUF_MERKER } from './lib/ersterAufruf';
import { telemetrieErlaubt, TELEMETRIE_EINSTELLUNG } from './lib/telemetrie';
import { fuegeInMcpJsonEin, hatCachlyMcpEintrag } from './lib/mcpJson';
import { erkenneGitHost, ersetzeStringWert, fuegeStringWertEin } from './lib/gitHost';
import { frischeBuendelAuf, installiereAmbientHooks, installiereClsHook, installiereCopilotHooks } from './lib/projektHooks';
import {
  legeSchluesselImHeimAb, liesHeimKennung, liesHeimSchluessel, schluesselFingerabdruck, type HeimAblage,
} from './lib/schluessel';
import { hilfeZu, hilfeZuFehler, type SchluesselGrund } from './lib/schluesselHilfe';
import { bereinigeAltbestand, type AltbestandErgebnis } from './lib/altbestand';
import { setzeInCi } from './lib/eigenerServer';
import {
  ADRESSE_KNOPF, adressHinweis, CLOUD_KNOPF, GESPERRTE_ADRESSE, leseServerAdresse, nenntEigenenServer,
  type AdressGrund, type ServerAdresse,
} from './lib/serverAdresse';
import { nachzugText, zieheServerNach } from './lib/serverNachziehen';
import { editorFassung, programmName } from './lib/programm';
import { kontoPfad, liesKontoDatei, werteKontoAus } from './lib/konto';
import {
  DASHBOARD_URL, ersatzAngelegtText, grundAusFehler, ersetzeKennungInOrdnern, brainWegText, ersatzFehlerText, ersetzeHeimInstanz, istSofortTestSchluessel,
} from './lib/brainWeg';
import { istLektionAbgelehnt, abweisungText } from './lib/lektionAbgelehnt';
import { ergaenzeGitExclude, schreibeRegelwissen } from './lib/regelwissen';
import {
  STARTWISSEN_FRIST_MS, STARTWISSEN_VERSUCHE, startwissenAufruf, startwissenFaellig, startwissenSchluessel,
} from './lib/startwissen';
import {
  VERTRAUEN_BEFEHL, VERTRAUEN_STATUSLEISTE, VERTRAUEN_STATUSLEISTE_HILFE, VERTRAUEN_MELDUNG, VERTRAUEN_KNOPF,
  VERTRAUEN_CHAT_ANTWORT, ALTBESTAND_KNOPF, altbestandText, HEIM_KONFLIKT_MELDUNG, HEIM_KONFLIKT_ERSETZEN,
  HEIM_KONFLIKT_BEHALTEN, heimFehlerText,
} from './lib/vertrauen';
import {
  isAiRuleFile, ruleExplanation, scanRuleFileText, stripInvisibleUnicode, type RuleAuditFinding,
} from './lib/ruleAudit';
import {
  buildFileSidebarNodes, buildQuickActionNodes, buildTeamBrainNodes, buildTeamJoinCommand,
  type SidebarLesson, type SidebarNode,
} from './lib/sidebarModel';
import {
  buildMcpSpec, istLokal, registerNativeMcpProvider, type McpSpec, type RegisteredMcpProvider,
} from './lib/mcpProvider';
import {
  POSTFACH_HINWEIS_TAKT_MS, abrufPfad, chatText, hinweisLeser, hinweisText,
  neuePost, postfachNameFuer, quittung, sammelText, zeigeArt, type PostfachNachricht,
} from './lib/postfachHinweis';
import { PostfachStromLaeufer, stromPfad, type StromAntwort } from './lib/postfachStrom';
import { oeffneImChat } from './lib/postfachChat';
import {
  BEFEHL as PROJEKT_SPEICHER_BEFEHL, ERSTER_RECALL_MERKER, STAND_OHNE_ADRESSE, agentKontextText, arbeitsbereichSchluessel,
  bauProjektSpeicherKnoten, erzeugeRecallMelder, pruefeProjektSpeicher, reparaturFuer,
  type ProjektInfo, type ProjektSpeicherStand, type RecallPfad,
} from './lib/projektSpeicher';
import { QUELLE as INSIGHTS_QUELLE, type InsightLektion } from './lib/repoInsights';
import { registriereRepoInsights } from './repoInsightsAnsicht';
import {
  fensterBereich, stempelFuer, trenne, type Fenster, type Getrennt, type ProjektLektion, type ProjektStempel,
} from './lib/projektBereich';
import { abrufStand, ausgeblendet, istPost, LISTE_MAX, quittungsZeile, zurueckSeit } from './lib/quittung';
import { statusErklaerung, statusText, type StatusBereich } from './lib/statusZeile';
import { hinweisKam, nimmHinweis, PANEL_KNOPF } from './lib/panelHinweis';
import { ohneLinks } from './lib/meldungstext';
import { saeubere, saeubereWerte } from './lib/geheimnisWache';

interface TopLesson {
  topic: string;
  outcome: string;
  recall_count: number;
  severity?: string;
  what_worked: string;
  ts: string;
  author?: string;
  tags?: string[];
  file_paths?: string[];
  /** Aus welchem Projekt sie stammt. Fehlt bei alten Lektionen und aelteren Servern. */
  projekt?: ProjektStempel;
}

interface MemoryData {
  lesson_count: number;
  context_count: number;
  topics: string[];
  top_lessons: TopLesson[];
  last_session?: { summary?: string; focus?: string };
  memory_used_bytes: number;
  memory_limit_bytes: number;
  memory_used_pct: number;
  total_recall_count?: number;
  recall_limit?: number;
  goodwill_message?: string;
  // Ein Satz vom Server an den Menschen. Der Kanal existiert seit dem 13.08.2026
  // und wurde bis zum 17.08. NUR vom MCP-Server angezeigt — wer cachly ueber
  // dieses Panel benutzt und nicht ueber einen Agenten, sah ihn nie.
  notice?: string;
  iq_boost_pct?: number;
  team_authors?: string[];
  crystal?: { summary: string; patterns_hit: number; created_at: string };
}

/** `bound_projects` aus GET /instances/:id, nur fuer den Besitzer. */
type GebundeneProjekte = Array<{ project_id?: string; project_name?: string }>;

interface BrainHealth {
  /** Welches Brain das ist. */
  instanz?: string;
  gebunden?: GebundeneProjekte;
  lessons: number;
  contexts: number;
  lastSession: string | null;
  status: 'healthy' | 'empty' | 'degraded' | 'unreachable' | 'setup_needed';
  tier: string;
  totalRecalls: number;
  recallLimit: number; // -1 = unlimited
  topLessons: TopLesson[];
  topics: string[];
  memoryUsedBytes: number;
  memoryLimitBytes: number;
  memoryUsedPct: number;
  iqBoostPct: number;
  teamAuthors: string[];
  crystal: { summary: string; patterns_hit: number; created_at: string } | null;
  pendingLessons: number; // locally queued offline, not yet synced
  goodwillMessage: string | null;
  notice: string | null;
  insights: BrainInsights | null;
  /** Sofort-Test-Schluessel: noch kein Konto dahinter. */
  testBrain?: boolean;
  /** Warum die API den Schluessel abgelehnt hat (nur bei status `setup_needed`). */
  abweisung?: SchluesselGrund;
}

interface BrainInsights {
  recalls_total: number;
  reuse_pct: number;
  ttfr_p50_sec: number;
  ttfr_p90_sec: number;
}

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `~${(n / 1_000_000).toFixed(1)}M tokens`;
  if (n >= 1_000)     return `~${(n / 1_000).toFixed(0)}k tokens`;
  return `~${n} tokens`;
}

function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h`;
  const days = Math.floor(seconds / 86400);
  const hours = Math.round((seconds % 86400) / 3600);
  return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
}

// ── Offline Lesson Queue ──────────────────────────────────────────────────────
// When the Brain is unreachable (no API key configured, or network error),
// lessons are stored locally in globalState and synced automatically once
// the Brain becomes available again. Nothing is lost.
interface OfflineLesson {
  topic: string;
  outcome: string;
  what_worked: string;
  context?: string;
  severity?: string;
  tags?: string[];
  file_paths?: string[];
  author?: string;
  /** Das Projekt beim Speichern, nicht das beim Abschicken: Dann kann ein anderes offen sein. */
  projekt?: ProjektStempel;
  source: string;
  savedAt: number; // epoch ms
}
const OFFLINE_QUEUE_KEY = 'cachly.offlineLessonQueue';
let syncTimer: NodeJS.Timeout | undefined;

function enqueueOfflineLesson(lesson: OfflineLesson): void {
  if (!extensionContext) return;
  const queue = extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []);
  // Cap at 500 lessons to avoid unbounded growth
  queue.push(saeubereWerte(lesson).wert);
  if (queue.length > 500) queue.splice(0, queue.length - 500);
  void extensionContext.globalState.update(OFFLINE_QUEUE_KEY, queue);
}

/** Der laufende Durchlauf; wer waehrenddessen ruft, haengt sich an (nie zwei zugleich). */
let flushLaeuft: Promise<number> | undefined;
let flushAngefragt = false;

/**
 * Schickt die Warteschlange ab. Es laeuft immer nur ein Durchlauf. Wechselt waehrenddessen
 * Schluessel oder Brain (neues Brain nach 404, Anmeldung), folgt mit den neuen Angaben ein
 * weiterer, sonst laege der Rest bis zum naechsten 5-Minuten-Takt.
 */
export function flushOfflineQueue(): Promise<number> {
  flushAngefragt = true;
  if (!flushLaeuft) flushLaeuft = flushSchleife();
  return flushLaeuft;
}

async function flushSchleife(): Promise<number> {
  let synced = 0;
  let zuletzt: string | undefined;
  try {
    do {
      flushAngefragt = false;
      const zugang = await flushZugang();
      const kennung = zugang ? JSON.stringify(zugang) : undefined;
      if (zugang && kennung !== zuletzt) {
        zuletzt = kennung;
        synced += await flushDurchlauf(zugang);
        flushAngefragt = true; // einmal nachsehen, ob der Zugang noch derselbe ist
      }
    } while (flushAngefragt);
    if (synced > 0) refreshSidebars();
    return synced;
  } finally {
    flushLaeuft = undefined;
  }
}

interface FlushZugang { apiKey: string; instanceId: string; baseUrl: string }

/** Undefined: nichts zu senden oder kein gueltiger Zugang. */
async function flushZugang(): Promise<FlushZugang | undefined> {
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const server = serverAdresse(config);
  if (!extensionContext || !isValidApiKey(apiKey) || !instanceId || server.art === 'unbrauchbar') return undefined;
  if (extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []).length === 0) return undefined;
  return { apiKey, instanceId, baseUrl: server.url };
}

async function flushDurchlauf({ apiKey, instanceId, baseUrl }: FlushZugang): Promise<number> {
  // Kopie: enqueueOfflineLesson haengt an dasselbe Array an, waehrend hier gesendet wird.
  const queue = [...extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, [])];

  let synced = 0;
  let brainWeg = false;
  let weggrund: string | undefined;
  const erledigt: string[] = [];
  const abweisungen: string[] = [];
  for (const lesson of queue) {
    try {
      await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/learn`, apiKey, {
        ...lesson,
        source: lesson.source + '-offline-sync',
      });
      synced++;
      erledigt.push(JSON.stringify(lesson));
      schreibenGesperrt = false;
    } catch (e) {
      // 409: endgueltige Absage der API (Team-Thema, fremdes Ergebnis). Die Lektion verlaesst die
      // Warteschlange; der Nutzer liest den Text einmal (unten).
      if (istLektionAbgelehnt(e)) { abweisungen.push(abweisungText(e)); erledigt.push(JSON.stringify(lesson)); continue; }
      // vscode-4: Schluessel/Brain abgelehnt: die uebrigen nicht ebenfalls abschicken.
      // Alle Lektionen bleiben in der Warteschlange, bis ein gueltiger Schluessel da ist.
      if (istAbgelehnt(e)) {
        log('offline queue: key or Brain rejected by server, flush stopped', (e as HttpError).status);
        if (istNurLesen(e)) schreibenGesperrt = true;
        brainWeg = (e as HttpError).status === 404;
        weggrund = grundAusFehler(e);
        break;
      }
    }
  }

  // Nur das Erledigte herausnehmen. Den alten Stand zurueckzuschreiben verlor Lektionen, die
  // waehrend des Sendens dazukamen. Vergleich ueber den Inhalt: VS Code legt beim Speichern
  // Kopien ab, dieselbe Lektion ist danach ein anderes Objekt.
  if (erledigt.length > 0) {
    const rest = extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []).filter((l) => {
      const i = erledigt.indexOf(JSON.stringify(l));
      if (i < 0) return true;
      erledigt.splice(i, 1);
      return false;
    });
    await extensionContext.globalState.update(OFFLINE_QUEUE_KEY, rest);
  }
  if (abweisungen.length > 0) {
    void vscode.window.showWarningMessage(`🧠 cachly did not store ${abweisungen.length === 1 ? 'a queued lesson' : `${abweisungen.length} queued lessons`}: ${[...new Set(abweisungen)].join(' ')}`);
  }
  // Erst NACH dem Speichern der Warteschlange. Den Durchlauf ins neue Brain startet flushSchleife,
  // weil sich die Kennung geaendert hat.
  if (brainWeg) await behandleBrainWeg(baseUrl, apiKey, instanceId, '', weggrund);
  return synced;
}

function startSyncTimer(): void {
  if (syncTimer) clearInterval(syncTimer);
  // Try to flush offline queue every 5 minutes
  syncTimer = setInterval(() => { void flushOfflineQueue(); }, 5 * 60 * 1000);
}

// ── Ambient Learning state ────────────────────────────────────────────────────
interface AmbientEntry { sampleEdit: string; count: number; prompted: boolean }
const ambientMap = new Map<string, AmbientEntry>();
let ambientDebounce: NodeJS.Timeout | undefined;

// Auto-context capture state: debounce + per-session dedupe so we POST each file
// at most once per editor session (no API spam).
let autoContextDebounce: ReturnType<typeof setTimeout> | undefined;
const capturedContextFiles = new Set<string>();

// ── CLS: Compiler Learning Stream state ──────────────────────────────────────
// Tracks diagnostic errors that appeared, then disappeared after an edit.
// When an error vanishes → infer a (problem, fix) pair and save as a brain lesson.
interface ClsTrackedDiag {
  message: string;
  source: string;
  code: string;
  languageId: string;
  uri: string;
  appearedAt: number;
}
// key = `${uri}::${code}::${message.slice(0,40)}`
const clsActiveErrors = new Map<string, ClsTrackedDiag>();
let clsLastEditedUri = '';
let clsLastEditTime = 0;

// ── Proactive notification budget ────────────────────────────────────────────
// Cachly grew five surfaces that may interrupt unasked — proactive briefing,
// the ambient "save this pattern?" prompt, CLS auto-learn, framework detection
// and the session summary. Each gated itself locally (once per file, once per
// session, …), which looked reasonable per surface and added up to a popup
// every few minutes.
//
// They now share one budget: at most one interruption every
// PROACTIVE_MIN_GAP_MS, and PROACTIVE_MAX_PER_SESSION in total. Whatever the
// budget denies degrades to the status bar — always visible, never in the way.
// `cachly.quietMode` turns every proactive popup off outright.
const PROACTIVE_MIN_GAP_MS = 20 * 60_000;
const PROACTIVE_MAX_PER_SESSION = 3;
let lastProactiveAt = 0;
let proactiveCount = 0;

/**
 * Ask for permission to interrupt the user. Returns true at most
 * PROACTIVE_MAX_PER_SESSION times per session and never twice within
 * PROACTIVE_MIN_GAP_MS — the caller must fall back to a status-bar message.
 * Callers spend the budget by asking, so only call it right before showing.
 */
function claimInterrupt(): boolean {
  if (vscode.workspace.getConfiguration('cachly').get<boolean>('quietMode', false)) return false;
  if (proactiveCount >= PROACTIVE_MAX_PER_SESSION) return false;
  if (Date.now() - lastProactiveAt < PROACTIVE_MIN_GAP_MS) return false;
  lastProactiveAt = Date.now();
  proactiveCount++;
  return true;
}

/** Wann zuletzt eine Meldung zum Start kam (Begruessung, Ende des Tests). Sie zaehlen nicht zum Budget. */
let startmeldungAm = 0;

/**
 * Der eine Hinweis je Installation auf das Brain-Panel (lib/panelHinweis.ts), an einer Meldung, die es ohnehin gibt:
 * nach der Einrichtung oder beim ersten Treffer. Von selbst kommt sie nur dieses eine Mal, nicht im Ruhemodus und nie zu
 * etwas anderem dazu: der Karte "Repo Insights", einer Meldung zum Start oder einem anderen Vorschlag.
 * `immer`: Sie antwortet auf einen Klick oder sagt, was geschrieben wurde. Dann kommt sie in jedem Fall, den Knopf
 * traegt sie auch dann nur beim ersten Mal (`mitKnopf: false`: gar nicht, der Hinweis bleibt frei).
 * Ergebnis: Steht die Meldung da?
 */
async function zeigePanelHinweis(text: string, { immer = false, mitKnopf = true, mitLink = true } = {}): Promise<boolean> {
  const { globalState, globalStorageUri } = extensionContext;
  const ordner = globalStorageUri?.fsPath;
  if (!immer) {
    if (hinweisKam(globalState, ordner) || Date.now() - startmeldungAm < PROACTIVE_MIN_GAP_MS) return false;
    if (await repoInsightsOffen || !claimInterrupt()) return false;
  }
  const erstmals = mitKnopf && await nimmHinweis(globalState, ordner);
  if (!erstmals && !immer) return false;
  const testBrain = mitLink && istSofortTestSchluessel(vscode.workspace.getConfiguration('cachly').get<string>('apiKey', ''));
  void vscode.window.showInformationMessage(text, ...(erstmals ? [PANEL_KNOPF] : []), ...(testBrain ? ['Link Account'] : []))
    .then((wahl) => {
      if (wahl === PANEL_KNOPF) void showBrainHealthPanel();
      else if (wahl === 'Link Account') void linkAccountCommand();
    });
  return true;
}

let statusBarItem: vscode.StatusBarItem;
let refreshTimer: NodeJS.Timeout | undefined;
let postfachTimer: NodeJS.Timeout | undefined;
let lastHealth: BrainHealth | undefined;
/** Zaehler je Lektion beim letzten Blick auf ein Brain. Der Vergleich sagt, was seitdem zurueckkam (lib/quittung.ts). */
let letzterBlick: { instanz?: string; abrufe: ReadonlyMap<string, number> } | undefined;

// Last snapshot that actually carried data, persisted across editor restarts.
// On a cold start the first fetch often runs before the network is up (or while
// the instance is still waking) and comes back zeroed — which repainted real
// monthly counters as "0/500 recalls" after every reboot. We render this
// snapshot instead until a good fetch replaces it.
const LAST_GOOD_HEALTH_KEY = 'cachly.lastGoodHealth';
interface HealthSnapshot {
  lessons: number;
  totalRecalls: number;
  recallLimit: number;
  ts: number;
}
let brainPanel: vscode.WebviewPanel | undefined;
/** Was das Panel gerade zeigt. Eine spaete Antwort darf keine andere Seite ueberschreiben. */
let brainSeite: 'health' | 'lessons' | undefined;
let extensionContext: vscode.ExtensionContext;

// Resolved once on activation from the real extension manifest so telemetry
// always reports the installed version (was hardcoded → analytics stuck on one).
/**
 * The marketplace identity of this extension: `<publisher>.<name>` from
 * package.json. It is written here ONCE.
 *
 * It used to be written twice, and the two spellings had already drifted:
 * `activate()` looked up `cachly-dev.cachly-brain` (correct), while the
 * User-Agent looked up `cachly.cachly-brain` (wrong publisher). The wrong
 * lookup returns undefined, silently falls back to `'0'`, and every install
 * on earth reported itself as `cachly-vscode/0`. Nothing failed, nothing
 * logged — the version was simply always wrong.
 */
const EXTENSION_ID = 'cachly-dev.cachly-brain';

let extensionVersion = '0.0.0';

// Session-summary tracking: count lessons saved during this VS Code window session
let sessionLessonsAtActivation = 0;
let sessionActivatedAt = 0;

// ── Ambient recall net-token accounting (Ambient Recall Tier B, §6.7) ──────────
// The roadmap (§6.2) requires measuring the *net* token impact of pushing recall
// into context — not just the gross injected cost. We record injected tokens at
// the real injection surface (the @cachly participant streams lessons into chat).
// 03.11.2026: die frueher daraus abgeleitete Netto-Schaetzung (1.200 Token je
// Abruf) ist entfernt; angezeigt wird nur Gemessenes.
// Persisted cumulatively in globalState; the session view resets each activation.
const AMBIENT_INJECTED_KEY = 'cachly.ambientInjectedTokens';
const AMBIENT_INJECTIONS_KEY = 'cachly.ambientInjectionCount';
let sessionInjectedTokens = 0;
let sessionInjections = 0;

function estimateTokens(s: string): number {
  return Math.ceil((s ?? '').length / 4);
}

// Record one ambient injection (lessons surfaced into the AI's context). Bumps
// the session + cumulative counters and logs the gross cost. Best-effort — an
// accounting failure must never affect the recall itself.
function recordAmbientInjection(injectedTokens: number, lessonsSurfaced: number): void {
  if (injectedTokens <= 0 || lessonsSurfaced <= 0) return;
  sessionInjectedTokens += injectedTokens;
  sessionInjections += lessonsSurfaced;
  try {
    if (extensionContext) {
      const totalTok = extensionContext.globalState.get<number>(AMBIENT_INJECTED_KEY, 0) + injectedTokens;
      const totalInj = extensionContext.globalState.get<number>(AMBIENT_INJECTIONS_KEY, 0) + lessonsSurfaced;
      void extensionContext.globalState.update(AMBIENT_INJECTED_KEY, totalTok);
      void extensionContext.globalState.update(AMBIENT_INJECTIONS_KEY, totalInj);
    }
  } catch { /* best-effort */ }
  log(`ambient-recall: injected ~${injectedTokens} tok across ${lessonsSurfaced} lesson(s) ` +
    `(session ~${sessionInjectedTokens} tok / ${sessionInjections} surfaced)`);
}

/**
 * Der Server aus `cachly.apiUrl` (lib/serverAdresse.ts). Nur die Benutzer-Einstellung zaehlt:
 * Ein fremdes Repository darf die Adresse nicht in .vscode/settings.json umbiegen, sonst
 * gingen Schluessel und GitHub-Token an seinen Server.
 */
function serverAdresse(config?: vscode.WorkspaceConfiguration): ServerAdresse {
  // Solange jemand die Adresse tippt, gilt keine: nichts wird gesendet, nichts geschrieben.
  if (neueAdresseTimer) return leseServerAdresse(GESPERRTE_ADRESSE);
  const cfg = config ?? vscode.workspace.getConfiguration('cachly');
  const inspected = typeof cfg.inspect === 'function' ? cfg.inspect<string>('apiUrl') : undefined;
  const eintrag = inspected !== undefined ? inspected.globalValue : cfg.get<string>('apiUrl', '');
  // Ein eigener Server, den nur das Projekt nennt: nicht dorthin senden, aber auch nicht still zu cachly.
  if (!String(eintrag ?? '').trim() && nurImProjekt()) return { art: 'unbrauchbar', url: GESPERRTE_ADRESSE, grund: 'nur-im-projekt' };
  return leseServerAdresse(eintrag);
}

/** Nennt das Projekt in diesem Fenster einen eigenen Server? Siehe nenntEigenenServer(). */
function nurImProjekt(): boolean {
  const { workspaceFile, workspaceFolders } = vscode.workspace;
  const dateien = (workspaceFolders ?? []).filter(({ uri }) => uri.scheme === 'file')
    .map(({ uri }) => path.join(uri.fsPath, '.vscode', 'settings.json'));
  if (workspaceFile?.scheme === 'file') dateien.push(workspaceFile.fsPath);
  // Container, WSL, SSH: Dort landet, was in der devcontainer.json unter `customizations.vscode.settings` steht.
  const ablage = vscode.env.remoteName ? extensionContext?.globalStorageUri?.fsPath : undefined; // …/data/User/globalStorage/<id>
  if (ablage) dateien.push(path.join(ablage, '..', '..', '..', 'Machine', 'settings.json'));
  return dateien.some((datei) => {
    try { return nenntEigenenServer(fs.readFileSync(datei, 'utf8')); } catch { return false; }
  });
}

/**
 * Die Basis jeder API-Adresse. Nie `config.get` mit Vorgabe an der Stelle selbst: Ein leeres
 * `cachly.apiUrl` ergaebe eine Adresse ohne Rechner und fuer immer "OFFLINE". Bei einer
 * unbrauchbaren Einstellung kommt GESPERRTE_ADRESSE zurueck, und transport() sendet nichts.
 */
function apiBaseUrl(config?: vscode.WorkspaceConfiguration): string {
  return serverAdresse(config).url;
}

/** Gruende, zu denen von selbst schon eine Meldung kam. Leer, sobald die Adresse wieder stimmt. */
const gemeldeteAdressen = new Set<AdressGrund>();

/**
 * Ist `cachly.apiUrl` unbrauchbar? Dann sendet die Erweiterung nichts, und der Mensch liest, warum.
 * `gefragt`: Er hat gerade etwas angeklickt, also jedes Mal. Von selbst nur einmal je Grund und
 * nicht im Ruhemodus; die Statusleiste zeigt es immer.
 */
function adresseUnbrauchbar(gefragt = true): boolean {
  if (neueAdresseTimer) {
    if (!gefragt) return true;
    uebernimmNeueAdresse(); // wer klickt, tippt nicht mehr
  }
  const config = vscode.workspace.getConfiguration('cachly');
  const server = serverAdresse(config);
  if (server.art !== 'unbrauchbar') {
    gemeldeteAdressen.clear();
    return false;
  }
  if (!gefragt && (gemeldeteAdressen.has(server.grund) || config.get<boolean>('quietMode', false))) return true;
  gemeldeteAdressen.add(server.grund);
  const knoepfe = server.grund === 'nur-im-projekt' ? [ADRESSE_KNOPF, CLOUD_KNOPF] : [ADRESSE_KNOPF];
  void vscode.window.showWarningMessage(`🧠 cachly: ${adressHinweis(server.grund)}`, ...knoepfe).then((wahl) => {
    if (wahl === ADRESSE_KNOPF) void vscode.commands.executeCommand('workbench.action.openSettings', 'cachly.apiUrl');
    // Ausdruecklich eingetragen heisst entschieden: Dann zaehlt das Projekt nicht mehr.
    if (wahl === CLOUD_KNOPF) {
      void config.update('apiUrl', DEFAULT_API_URL, vscode.ConfigurationTarget.Global)
        .then(uebernimmNeueAdresse, (e: Error) => void vscode.window.showErrorMessage(saeubere(`🧠 cachly: ${e.message}`)));
    }
  });
  return true;
}

// Last valid instanceId resolved via getEffectiveInstanceId() — used by sync providers
// (sidebar Quick Actions, native MCP provider) when the ID lives in git-root settings.json.
let lastResolvedInstanceId = '';

// ── Output channel / structured logging ───────────────────────────────────────
// A single "Cachly Brain" output channel that records every config resolution,
// HTTP call (status + latency) and diagnostic. When a user reports "OFFLINE",
// the logs here (or the Brain Doctor below) say exactly why — no guessing.
let outputChannel: vscode.OutputChannel | undefined;
function getOutputChannel(): vscode.OutputChannel {
  if (!outputChannel) {
    outputChannel = vscode.window.createOutputChannel('Cachly Brain');
  }
  return outputChannel;
}
function log(message: string, ...details: unknown[]): void {
  const ts = new Date().toISOString();
  let line = `[${ts}] ${message}`;
  if (details.length) {
    line += ' ' + details.map((d) =>
      typeof d === 'string' ? d : (() => { try { return JSON.stringify(d); } catch { return String(d); } })(),
    ).join(' ');
  }
  getOutputChannel().appendLine(saeubere(line));
}

// VS Code's .vscode/settings.json is JSONC. parseJsonc (from ./lib/config) is
// used everywhere we read it — plain JSON.parse throws on comments/trailing
// commas, which used to cause stale-cache fallback and settings.json wipes.


export function activate(context: vscode.ExtensionContext) {
  extensionContext = context;
  // Read the real installed version from the manifest (EXTENSION_ID).
  extensionVersion =
    (vscode.extensions.getExtension(EXTENSION_ID)?.packageJSON?.version as string | undefined) ??
    (context.extension?.packageJSON?.version as string | undefined) ??
    extensionVersion;
  context.subscriptions.push({ dispose: () => brainPanel?.dispose() });
  context.subscriptions.push(getOutputChannel());
  log(`Cachly Brain activated (v${extensionVersion})`);

  // Workspace Trust. Ein neu geoeffneter Ordner ist zuerst NICHT vertraut. Dann
  // laeuft nur der harmlose Teil (Statusleiste, eine Meldung mit Knopf); alles,
  // was Dateien schreibt, ein Konto anlegt oder das Netz anspricht, wartet auf
  // das Vertrauen. Siehe lib/vertrauen.ts.
  if (!vscode.workspace.isTrusted) {
    activateRestricted(context);
    return;
  }
  activateFull(context);
}

// ── Workspace Trust: eingeschraenkter Modus ──────────────────────────────────

let restrictedAktiv: vscode.Disposable[] = [];
let vertrauenMeldungGezeigt = false;

function zeigeVertrauensMeldung(): void {
  void vscode.window.showInformationMessage(VERTRAUEN_MELDUNG, VERTRAUEN_KNOPF).then((wahl) => {
    if (wahl === VERTRAUEN_KNOPF) void vscode.commands.executeCommand(VERTRAUEN_BEFEHL);
  });
}

/** Befehle, die auch ohne Vertrauen echt laufen: Sie lesen nur Regeldateien, ohne Netz. */
const LOKALE_BEFEHLE = new Set(['cachly.auditRuleFiles', 'cachly.explainRuleFinding']);

let lokalerPrueferGestartet = false;

/**
 * Der Pruefer fuer KI-Regeldateien liest nur und schickt nichts ins Netz. Er laeuft deshalb schon im
 * eingeschraenkten Modus: Ein frisch geklontes, fremdes Repo ist genau der Fall, fuer den er da ist.
 * Praxistest 03.12.2026 (code serve-web, VSIX 0.13.0, CLAUDE.md mit 6 Befunden): vor dem Vertrauen 0, danach 6.
 * Einmal gestartet, bleibt er nach dem Vertrauen derselbe (kein zweiter Satz Diagnosen).
 */
function starteLokalenPruefer(context: vscode.ExtensionContext): void {
  if (lokalerPrueferGestartet) return;
  lokalerPrueferGestartet = true;
  context.subscriptions.push(
    vscode.commands.registerCommand('cachly.auditRuleFiles', auditWorkspaceRuleFilesCommand),
    vscode.commands.registerCommand('cachly.explainRuleFinding', explainRuleFindingCommand),
  );
  initOfflineRuleAudit(context);
}

/**
 * Eingeschraenkter Modus: kein Schreiben, kein Netz, kein Konto. Nur
 *  - der Pruefer fuer KI-Regeldateien (liest nur, ohne Netz),
 *  - ein Eintrag in der Statusleiste, der den Vertrauensdialog oeffnet,
 *  - eine einmalige Meldung mit demselben Knopf,
 *  - Platzhalter fuer alle anderen Befehle (sonst hiesse es "Befehl nicht gefunden")
 *    und fuer @cachly im Chat,
 * und ein Zuhoerer, der nach dem Vertrauen den vollen Weg startet.
 */
function activateRestricted(context: vscode.ExtensionContext): void {
  log('Restricted Mode: folder is not trusted — cachly waits (no files, no account, no network); AI rule files are checked offline');

  const eintrag = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  eintrag.text = VERTRAUEN_STATUSLEISTE;
  eintrag.tooltip = VERTRAUEN_STATUSLEISTE_HILFE;
  eintrag.command = VERTRAUEN_BEFEHL;
  eintrag.show();
  restrictedAktiv.push(eintrag);

  const contributed = ((context.extension?.packageJSON?.contributes?.commands ?? []) as Array<{ command?: string }>)
    .map((c) => c.command)
    .filter((c): c is string => typeof c === 'string');
  for (const id of new Set([...contributed, 'cachly.linkAccount'])) {
    if (LOKALE_BEFEHLE.has(id)) continue;
    restrictedAktiv.push(vscode.commands.registerCommand(id, zeigeVertrauensMeldung));
  }
  starteLokalenPruefer(context);

  const chatApi = (vscode as unknown as { chat?: typeof vscode.chat }).chat;
  if (chatApi?.createChatParticipant) {
    try {
      const teilnehmer = chatApi.createChatParticipant('cachly.brain', (_request, _ctx, stream) => {
        stream.markdown(VERTRAUEN_CHAT_ANTWORT);
        stream.button({ command: VERTRAUEN_BEFEHL, title: VERTRAUEN_KNOPF });
        return {};
      });
      restrictedAktiv.push(teilnehmer);
    } catch (e) { log('Restricted Mode: chat placeholder not registered', (e as Error).message); }
  }

  if (!vertrauenMeldungGezeigt) {
    vertrauenMeldungGezeigt = true;
    zeigeVertrauensMeldung();
  }

  // Nach dem Vertrauen: Platzhalter weg, voller Weg wie bei einem vertrauten Ordner.
  context.subscriptions.push(
    { dispose: () => { for (const d of restrictedAktiv) { try { d.dispose(); } catch { /* schon weg */ } } restrictedAktiv = []; } },
    vscode.workspace.onDidGrantWorkspaceTrust(() => {
      log('Workspace trust granted — starting cachly');
      for (const d of restrictedAktiv) { try { d.dispose(); } catch { /* schon weg */ } }
      restrictedAktiv = [];
      activateFull(context);
    }),
  );
}

let vollAktiviert = false;

function activateFull(context: vscode.ExtensionContext): void {
  if (vollAktiviert) return;
  vollAktiviert = true;

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'cachly.showBrainHealth';
  statusBarItem.tooltip = 'Cachly Brain — click for details';
  context.subscriptions.push(statusBarItem);

  // Commands
  context.subscriptions.push(
    vscode.commands.registerCommand('cachly.showBrainHealth', showBrainHealthPanel),
    vscode.commands.registerCommand('cachly.showLessons', showLessonsPanel),
    vscode.commands.registerCommand('cachly.refreshBrain', () => updateStatusBar()),
    vscode.commands.registerCommand('cachly.saveLesson', saveLessonCommand),
    vscode.commands.registerCommand('cachly.setupAI', setupAICommand),
    vscode.commands.registerCommand('cachly.setup', setupAICommand),
    vscode.commands.registerCommand('cachly.fixConnection', behebeVerbindung),
    vscode.commands.registerCommand('cachly.linkAccount', linkAccountCommand),
    vscode.commands.registerCommand('cachly.recallForFile', recallForFileCommand),
    vscode.commands.registerCommand('cachly.resetAuth', resetAuthCommand),
    vscode.commands.registerCommand('cachly.diagnose', runBrainDoctor),
    vscode.commands.registerCommand('cachly.showLogs', () => getOutputChannel().show(true)),
    vscode.commands.registerCommand('cachly.saveSelectionAsLesson', saveSelectionAsLessonCommand),
    vscode.commands.registerCommand('cachly.importFromGit', importFromGitCommand),
    vscode.commands.registerCommand('cachly.inviteTeammate', inviteTeammateCommand),
    vscode.commands.registerCommand(PROJEKT_SPEICHER_BEFEHL.pruefen, () => pruefeProjektSpeicherJetzt()),
    vscode.commands.registerCommand(PROJEKT_SPEICHER_BEFEHL.reparieren, repariereProjektSpeicher),
    vscode.commands.registerCommand(PROJEKT_SPEICHER_BEFEHL.uebernehmen, uebernehmeInAgentKontext),
  );

  // Zuerst der Server: Die Hooks im Projekt laufen auch ohne den Editor und senden, sobald jemand tippt.
  void gleicheServerAb('start');
  context.subscriptions.push(
    vscode.workspace.onDidChangeWorkspaceFolders(() => void gleicheServerAb('folders')),
    vscode.window.onDidChangeActiveTextEditor((editor) => void gleicheNeuesProjektAb(editor?.document.uri)),
    { dispose: () => clearTimeout(neueAdresseTimer) },
  );

  // Wave 2 + Wave 3: Activity Bar Sidebar, native MCP provider, and offline AI rule scanner
  // (der Pruefer laeuft schon, wenn der Ordner vorher im eingeschraenkten Modus war)
  initSidebarAndNativeMcp(context);
  starteLokalenPruefer(context);

  // Einmal je Projekt: was die letzten 30 Commits zeigen, gelesen auf diesem Rechner (lib/repoInsights.ts).
  repoInsightsOffen = registriereRepoInsights(context, {
    findeGitWurzel: findGitRoot,
    darfSichMelden: claimInterrupt,
    ziel: insightsZiel,
    speichere: speichereRepoInsights,
    wartet: () => context.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []).some((l) => l.source === INSIGHTS_QUELLE),
    beiAenderung: (zeichne) => { sidebarRefreshListeners.push(zeichne); },
    log,
  });

  registerChatParticipant(context);

  // Record session start lesson count for end-of-session summary
  sessionActivatedAt = Date.now();
  void fetchBrainHealth().then((h) => { sessionLessonsAtActivation = h?.lessons ?? 0; }).catch(() => {});

  // Session-summary on window close
  context.subscriptions.push({
    dispose: () => void showSessionSummary(),
  });

  // Config change → restart loop
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('cachly')) beiNeuerEinstellung(e.affectsConfiguration('cachly.apiUrl'));
      if (e.affectsConfiguration(`cachly.${TELEMETRIE_EINSTELLUNG}`)) wendeTelemetrieAn();
    }),
    vscode.env.onDidChangeTelemetryEnabled(wendeTelemetrieAn),
  );
  wendeTelemetrieAn();

  // ── Ambient Learning: detect repeated edit patterns, prompt to save as lesson ─
  const cfg = vscode.workspace.getConfiguration('cachly');
  if (cfg.get<boolean>('ambientLearning', true)) {
    context.subscriptions.push(
      vscode.workspace.onDidChangeTextDocument((e) => {
        // Track last edited URI + time for CLS pairing
        clsLastEditedUri = e.document.uri.toString();
        clsLastEditTime = Date.now();

        if (ambientDebounce) clearTimeout(ambientDebounce);
        ambientDebounce = setTimeout(() => handleAmbientEdit(e), 1500);
      }),
    );
  }

  // ── CLS: Compiler Learning Stream — auto-learn from compiler errors ────────
  // When a diagnostic error appears, we track it. When it disappears after an
  // edit to that file, we infer a (problem→fix) pair and save it as a brain lesson.
  if (cfg.get<boolean>('clsLearning', true)) {
    context.subscriptions.push(
      vscode.languages.onDidChangeDiagnostics((e) => {
        void handleClsDiagnosticsChange(e);
      }),
    );
  }

  // ── Proactive briefing: warn the moment a risky file is opened (push, not pull) ─
  // v4 Move 2. Calls /instances/:id/briefing with event_type=file_open; if the
  // Brain holds a high-confidence failure pattern for this file, surface it before
  // the developer types anything. Debounced + deduped so it never nags.
  if (cfg.get<boolean>('proactiveBriefing', true)) {
    context.subscriptions.push(
      vscode.workspace.onDidOpenTextDocument((doc) => {
        if (doc.uri.scheme !== 'file') return;
        if (briefingDebounce) clearTimeout(briefingDebounce);
        briefingDebounce = setTimeout(() => void proactiveBriefingForDocument(doc), 1200);
      }),
    );
  }

  // ── Projektwissen in die Regeldateien von Copilot und Cursor (Abhakliste 5.2) ──
  // Beide Assistenten rufen smart_recall nie von sich aus auf, laden ihre
  // Regeldateien aber in jeden Chat. Beim Start und beim Dateiwechsel (hoechstens
  // alle 3 min) holt die Erweiterung den gerahmten Block vom Server und legt ihn
  // dort ab (lib/regelwissen.ts). Opt-out: cachly.regelwissen.
  if (cfg.get<boolean>('regelwissen', true)) {
    setTimeout(() => void regelwissenAktualisieren(), 5000);
    context.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (!editor || editor.document.uri.scheme !== 'file') return;
        if (regelwissenDebounce) clearTimeout(regelwissenDebounce);
        regelwissenDebounce = setTimeout(() => void regelwissenAktualisieren(), 10_000);
      }),
    );
  }

  // ── Start-Import der Git-Geschichte in ein leeres Brain (lib/startwissen.ts) ──
  // Fuer Installationen, die schon eingerichtet sind; nach einer neuen Einrichtung
  // stoesst writeWorkspaceFiles den Import selbst an.
  setTimeout(() => void startwissenAnstossen(), 4000);

  // ── Auto-capture WIP context → fills the Brain's "Context Entries" ─────────────
  // The plugin captures what you're working on (once per file per session, heavily
  // debounced) so context populates without an MCP agent. Opt-out: cachly.autoContext.
  if (cfg.get<boolean>('autoContext', true)) {
    context.subscriptions.push(
      vscode.window.onDidChangeActiveTextEditor((editor) => {
        if (!editor || editor.document.uri.scheme !== 'file') return;
        const docRef = editor.document;
        if (autoContextDebounce) clearTimeout(autoContextDebounce);
        autoContextDebounce = setTimeout(() => void captureWipContext(docRef), 8000);
      }),
    );
  }

  // ── CodeLens: Brain lessons relevant to open file ─────────────────────────
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider(
      { scheme: 'file' },
      new CachlyCodeLensProvider(),
    ),
  );

  startRefreshLoop();

  // Schon eingerichtete Installation: den ersten Aufruf nachholen, falls er je ausblieb
  // (Einrichtung vor diesem Fix, Instanz startete noch, Netz weg). Merker verhindert Wiederholung.
  {
    const c = vscode.workspace.getConfiguration('cachly');
    const k = c.get<string>('apiKey', '');
    const i = c.get<string>('instanceId', '');
    if (isValidApiKey(k) && i && !context.globalState.get<boolean>(ERSTER_AUFRUF_MERKER, false)) {
      setTimeout(() => void ersterAufrufMelden(apiBaseUrl(vscode.workspace.getConfiguration('cachly')), k, i), 6000);
    }
  }

  // ── Trial expiry banner — shown on startup if trial key is stored ──────────
  {
    const trialConfig = vscode.workspace.getConfiguration('cachly');
    const trialExpiresAt = trialConfig.get<string>('trialExpiresAt', '');
    if (trialExpiresAt) {
      const expiresDate = new Date(trialExpiresAt);
      const daysLeft = Math.ceil((expiresDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 7) startmeldungAm = Date.now();
      if (daysLeft <= 0) {
        void vscode.window.showWarningMessage(
          '🧠 Cachly: your trial period has ended — this Brain stays on the free tier, but stays tied to this key on this machine. Link Account moves this Brain and its lessons into your cachly account.',
          'Link Account',
        ).then((choice) => { if (choice === 'Link Account') void linkAccountCommand(); });
      } else if (daysLeft <= 7) {
        void vscode.window.showInformationMessage(
          `🧠 Cachly: ${daysLeft} day${daysLeft === 1 ? '' : 's'} left on your trial. Link Account moves this Brain and its lessons into your cachly account.`,
          'Link Account', 'Later',
        ).then((choice) => { if (choice === 'Link Account') void linkAccountCommand(); });
      }
    }
  }

  // ── Auto-Onboarding: silently provision credentials on every activation ─────
  // Zero-friction: try GitHub silent auth first, then instant-trial — no clicks.
  // Only falls back to the manual wizard if both methods are unavailable (offline).
  {
    const bootConfig = vscode.workspace.getConfiguration('cachly');
    const bootKey = bootConfig.get<string>('apiKey', '');
    const bootInstance = bootConfig.get<string>('instanceId', '');
    if (!isValidApiKey(bootKey) || !bootInstance) {
      // 0.12.22: Kein Sofort-Test-Konto in einem Fenster ohne Ordner. Automatische
      // Installationen (Marktplatz-Scanner, Container) oeffnen nur ein leeres
      // Fenster und legten so je ein Konto samt Brain an, ohne dass etwas
      // angebunden werden konnte. Mit Ordner startet es wie bisher; ohne Ordner
      // wartet es, bis der Mensch einen oeffnet.
      if (hatVertrautenOrdner()) {
        starteAutoSetup(context);
      } else {
        zeigeOrdnerHinweisEinmal(context);
        const hoerer = vscode.workspace.onDidChangeWorkspaceFolders(() => {
          if (!hatVertrautenOrdner()) return;
          hoerer.dispose();
          starteAutoSetup(context);
        });
        context.subscriptions.push(hoerer);
      }
    }
  }

  // Visible "welcome back" briefing once per activation (the startup wow).
  // Note: the extension must never POST /recall as a heartbeat — those pings
  // used to inflate the recall counter every ROI metric is derived from.
  // Recalls are only counted when an AI (or @cachly chat) actually reuses a lesson.
  void showStartupBriefing();

  // Offline queue: try to sync immediately on activation, then every 5 min
  startSyncTimer();
  void flushOfflineQueue().then((n) => {
    if (n > 0) {
      if (!vscode.workspace.getConfiguration('cachly').get<boolean>('quietMode', false)) {
        void vscode.window.showInformationMessage(
          `🧠 cachly: synced ${n} offline lesson${n === 1 ? '' : 's'} to your Brain.`,
        );
      }
      updateStatusBar();
    }
  });

  // Zero-Config Framework Detection — run once after workspace opens
  detectAndSuggestFrameworks(context);

  // Altbestand: Schluessel, die eine aeltere Fassung ins Projekt geschrieben hat
  // (.mcp.json, .claude/hooks, .git/hooks), kommen heraus und liegen danach im
  // Heimordner. Meldung nur, wenn wirklich einer gefunden wurde.
  // Danach das Hook-Buendel in Projekten auffrischen, in denen schon eines liegt:
  // ein Update brachte es bis 0.12.18 nur mit "cachly: Setup" dorthin.
  setTimeout(() => void nacheinander(() => bereinigeProjektAltbestand('start').then(() => buendelImProjektAuffrischen())), 1500);

  // MCP setup-detection: if Brain is configured but no .mcp.json found in workspace,
  // auto-write it — runs after silentAutoSetup has had time to complete (6s delay)
  setTimeout(() => checkMcpSetupAndNudge(context), 6000);
}

// ── Repo Insights ────────────────────────────────────────────────────────────

/** Ging die Karte bei diesem Start von selbst auf? Siehe starteAutoSetup. */
let repoInsightsOffen: Promise<boolean> = Promise.resolve(false);

/** Wohin die Karte speichert, wenn jemand klickt: immer der eingestellte Server. */
function insightsZiel(): { name: string; verbunden: boolean } {
  const config = vscode.workspace.getConfiguration('cachly');
  const server = serverAdresse(config);
  const name = server.art === 'eigen' ? new URL(server.url).host : server.art === 'standard' ? 'cachly.dev (EU)' : 'your server';
  const instanz = config.get<string>('instanceId', '') || lastResolvedInstanceId;
  return { name, verbunden: isValidApiKey(config.get<string>('apiKey', '')) && Boolean(instanz) };
}

/**
 * Klick auf "Save to my Brain". Der Weg fuehrt immer ueber die Warteschlange: So geht nichts verloren, wenn
 * das Brain fehlt oder nicht antwortet, und flushOfflineQueue() kennt den Server und jede Absage schon.
 */
async function speichereRepoInsights(lektionen: InsightLektion[], ordner: string): Promise<void> {
  const config = vscode.workspace.getConfiguration('cachly');
  const author = config.get<string>('authorName', '').trim();
  for (const l of lektionen) enqueueOfflineLesson({ ...l, ...stempel(l, ordner), ...(author ? { author } : {}), savedAt: Date.now() });
  if (adresseUnbrauchbar()) return;
  if (!insightsZiel().verbunden) {
    // Nicht warten: Der Befehl endet erst mit der Einrichtung, und die dauert, bis der Mensch sich angemeldet hat.
    // finishSetup schickt die Schlange selbst ab.
    void setupAICommand();
    return;
  }
  await flushLaeuft; // ein laufender Durchlauf kennt diese Lektionen noch nicht
  if (await flushOfflineQueue()) trackVSCodeEvent('vscode_lesson_saved', { instanceId: lastResolvedInstanceId, once: true });
}

// ── Auto-Onboarding: nur mit Ordner, nur einmal ──────────────────────────────

/** Mindestens ein Arbeitsordner ist offen und das Fenster ist vertraut. */
function hatVertrautenOrdner(): boolean {
  return vscode.workspace.isTrusted && (vscode.workspace.workspaceFolders?.length ?? 0) > 0;
}

/** Merkt sich im globalState, dass der Ordner-Hinweis schon kam (genau einmal, geraeteweit). */
const ORDNER_HINWEIS_MARKE = 'cachly.ordnerHinweisGezeigt';
const ORDNER_HINWEIS_TEXT =
  '🧠 Cachly: open a project folder (File → Open Folder) so cachly can connect your Brain to it.';
const ORDNER_HINWEIS_KNOPF = 'Open Folder';

/**
 * Fenster ohne Ordner: Cachly kann sich dort mit keinem Projekt verbinden. Der Nutzer
 * bekommt einmal einen klaren Hinweis mit Knopf, danach bleibt es still.
 */
function zeigeOrdnerHinweisEinmal(context: vscode.ExtensionContext): void {
  if (context.globalState.get<boolean>(ORDNER_HINWEIS_MARKE, false)) return;
  void context.globalState.update(ORDNER_HINWEIS_MARKE, true);
  log('No project folder open — cachly waits until you open one');
  void vscode.window.showInformationMessage(ORDNER_HINWEIS_TEXT, ORDNER_HINWEIS_KNOPF).then((wahl) => {
    if (wahl === ORDNER_HINWEIS_KNOPF) void vscode.commands.executeCommand('workbench.action.files.openFolder');
  });
}

let autoSetupAngestossen = false;

/** Startet silentAutoSetup hoechstens einmal je Aktivierung (kein zweites Konto, wenn zwei Wege gleichzeitig ausloesen). */
function starteAutoSetup(context: vscode.ExtensionContext): void {
  if (autoSetupAngestossen) return;
  autoSetupAngestossen = true;
  // Small delay so VS Code finishes loading before hitting the network
  setTimeout(() => {
    // Ordner in den 2 s wieder zu? Dann von vorn warten statt ein Konto ohne Ordner anzulegen.
    if (!hatVertrautenOrdner()) { autoSetupAngestossen = false; return; }
    if (adresseUnbrauchbar(false)) { autoSetupAngestossen = false; return; }
    void silentAutoSetup(context).then(async (provisioned) => {
      if (!provisioned) {
        // Automatische Einrichtung ist fehlgeschlagen (Anmeldung nötig, 403 oder offline).
        // Kein Merker "schon gezeigt" mehr: der Merker wurde frueher VOR dem Hinweis gesetzt
        // und sperrte Nutzer, die den Hinweis weggeklickt hatten, fuer immer aus.
        // Ein Klick auf "Set up now" oeffnet die Einrichtung; sonst bleibt die Statusleiste
        // als dauerhafter Hinweis ("Connect your Brain") stehen.
        updateStatusBar();
        // Ohne dieses Ereignis war "0 abgeschlossen" im Bericht nicht zu deuten: niemand
        // gefragt oder niemand geklickt? (23.12.2026)
        trackVSCodeEvent('vscode_setup_offered', { once: true });
        // Die Karte "Repo Insights" hat denselben Knopf. Zwei Aufforderungen zugleich stoeren,
        // also kommt diese hier erst beim naechsten Start.
        if (await repoInsightsOffen) return;
        void vscode.window.showInformationMessage(
          '🧠 Your AI forgets everything between sessions. Cachly gives it permanent memory. Free, 60-second setup.',
          'Set up now',
          'Later',
        ).then((action) => {
          if (action === 'Set up now') void vscode.commands.executeCommand('cachly.setup');
        });
      }
    });
  }, 2000);
}

// ── Neue Einstellung ──────────────────────────────────────────────────────────

/**
 * So lange ruht alles nach einer neuen Server-Adresse. VS Code speichert schon beim Tippen, und
 * `https://brain.example.co` ist eine gueltige Adresse, nur nicht die eigene: Der Schluessel ginge dorthin.
 */
const NEUE_ADRESSE_RUHE_MS = 2000;
/** Laeuft er, ist die Adresse noch nicht fertig: siehe serverAdresse(). */
let neueAdresseTimer: NodeJS.Timeout | undefined;

function beiNeuerEinstellung(neueAdresse: boolean): void {
  if (!neueAdresse && !neueAdresseTimer) { uebernimmEinstellung(); return; }
  clearTimeout(neueAdresseTimer);
  haltRefreshAn();
  neueAdresseTimer = setTimeout(uebernimmNeueAdresse, NEUE_ADRESSE_RUHE_MS);
}

function uebernimmNeueAdresse(): void {
  clearTimeout(neueAdresseTimer);
  neueAdresseTimer = undefined;
  abgeglichen.clear();
  uebernimmEinstellung();
}

/** Schluessel, Brain oder Server haben sich geaendert: Was davon abhaengt, beginnt neu. */
function uebernimmEinstellung(): void {
  startRefreshLoop();
  projektSpeicherStand = undefined;
  nativeMcpHandle?.refresh();
  cursorAnbindung?.refresh();
  refreshSidebars();
  void gleicheServerAb('settings');
}

// ── Refresh loop ──────────────────────────────────────────────────────────────

function haltRefreshAn(): void {
  if (refreshTimer) clearInterval(refreshTimer);
  stopPostfachHinweis();
}

function startRefreshLoop() {
  haltRefreshAn();

  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  // Use getEffectiveInstanceId async — for the synchronous gate we check global first,
  // and if missing, resolve git-root/folder instanceId asynchronously before giving up.
  const instanceIdQuick = config.get<string>('instanceId', '');

  if (adresseUnbrauchbar(false)) {
    zeigeAdresseInStatusleiste();
    return; // kein Takt: es gibt niemanden zu fragen, bis die Einstellung stimmt
  }

  if (!isValidApiKey(apiKey)) {
    statusBarItem.text = '$(brain) cachly: click to connect';
    statusBarItem.command = 'cachly.setup';
    statusBarItem.tooltip = 'Connect your AI Brain — free, one-click setup (no credit card)';
    statusBarItem.backgroundColor = undefined;
    statusBarItem.show();
    return;
  }

  const activateLoop = () => {
    // Restore normal click target after setup
    statusBarItem.command = 'cachly.showBrainHealth';
    statusBarItem.tooltip = 'Cachly Brain — click for details';
    statusBarItem.backgroundColor = undefined;

    updateStatusBar();
    const interval = config.get<number>('refreshInterval', 300) * 1000;
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(() => updateStatusBar(), interval);
    startPostfachHinweis(config);
  };

  if (!instanceIdQuick) {
    statusBarItem.text = '$(brain) cachly: click to connect';
    statusBarItem.command = 'cachly.setup';
    statusBarItem.tooltip = 'Connect your AI Brain — free, one-click setup (no credit card)';
    statusBarItem.backgroundColor = undefined;
    statusBarItem.show();
    void getEffectiveInstanceId().then((resolved) => {
      if (resolved) activateLoop();
    });
    return;
  }

  activateLoop();
}

// ── KI-Postfach: Hinweis bei neuer Post (Stufe 3, Welle B3) ──────────────────
//
// Jede Minute GET /postfach mit einem Leser je Rechner und Arbeitsbereich. Je
// neuer Nachricht ein Hinweis mit "Copy for chat" (gerahmter Text in die
// Zwischenablage) und "Dismiss"; danach Quittung, also genau ein Hinweis je
// Nachricht und Arbeitsbereich, auch nach einem Neuladen des Fensters. Nichts
// geht von selbst in einen Chat. Abschalten: cachly.postfach.hinweis = false.
// Weg fehlt (404) oder Schluessel abgelehnt (401/403): 30 min Pause, kein Hinweis.
const postfachGezeigt = new Set<string>();
let postfachLaeuft = false;
let postfachPauseBis = 0;
const POSTFACH_FEHLER_PAUSE_MS = 30 * 60 * 1000;

let postfachErster: NodeJS.Timeout | undefined;
// Live-Strom (Paket C3): weckt pruefePostfach in unter einer Sekunde. Solange er
// steht, ruht der 60-s-Abruf; faellt er aus, springt der Abruf wieder an.
let postfachStrom: PostfachStromLaeufer | undefined;
let postfachNochmal = false;

function stopPostfachHinweis(): void {
  if (postfachTimer) clearInterval(postfachTimer);
  if (postfachErster) clearTimeout(postfachErster);
  postfachTimer = undefined;
  postfachErster = undefined;
  postfachStrom?.stop();
  postfachStrom = undefined;
  postfachNochmal = false;
}

/** Oeffnet GET .../postfach/strom. Antwort ist ein Strom von Stuecken; schliesse() zerstoert die Verbindung. */
function oeffnePostfachStrom(url: string, apiKey: string): Promise<StromAntwort> {
  return new Promise((resolve, reject) => {
    const mod = transport(url);
    const req = mod.get(url, {
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Accept': 'text/event-stream', 'Cache-Control': 'no-cache', 'User-Agent': userAgent() },
    }, (res) => {
      const ra = Number.parseInt(String(res.headers['retry-after'] ?? ''), 10);
      resolve({
        status: res.statusCode ?? 0,
        retryAfterS: Number.isFinite(ra) ? ra : undefined,
        stuecke: res,
        schliesse: () => { res.destroy(); req.destroy(); },
      });
    });
    req.setTimeout(15_000, () => req.destroy(new Error('connect timeout')));
    req.on('error', reject);
  });
}

async function starteStrom(): Promise<void> {
  if (postfachStrom) return;
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  if (postfachStrom || !isValidApiKey(apiKey) || !instanceId) return;
  const url = `${apiBaseUrl(config)}${stromPfad(
    instanceId,
    postfachNameFuer(programmName(vscode.env.appName), config.get<string>('postfach.name', '')),
    hinweisLeser(vscode.env.machineId, postfachArbeitsbereich()),
  )}`;
  postfachStrom = new PostfachStromLaeufer({
    // Schluessel und Brain werden bei jedem Versuch frisch gelesen, falls sie sich aendern.
    oeffne: () => oeffnePostfachStrom(url, vscode.workspace.getConfiguration('cachly').get<string>('apiKey', apiKey)),
    beiPost: () => { void pruefePostfach(); },
    beiZustand: (live, grund) => {
      log(`postfach strom: ${live ? 'live' : 'aus'} (${grund})`);
      if (!live) void pruefePostfach(); // Luecke schliessen, dann haelt der 60-s-Abruf
    },
    setzeTimer: (fn, ms) => setTimeout(fn, ms),
    loescheTimer: (h) => clearTimeout(h as NodeJS.Timeout),
    zufall: Math.random,
    log,
  });
  postfachStrom.start();
}

function startPostfachHinweis(config: vscode.WorkspaceConfiguration): void {
  stopPostfachHinweis();
  if (!config.get<boolean>('postfach.hinweis', true)) return;
  // Erster Abruf nach 15 s: der Start der Erweiterung hat Vorrang.
  postfachErster = setTimeout(() => {
    void pruefePostfach();
    void starteStrom().catch((e) => log(`postfach strom: ${String(e)}`));
  }, 15_000);
  postfachTimer = setInterval(() => {
    if (postfachStrom?.istLive) return; // der Strom meldet neue Post selbst
    void pruefePostfach();
  }, POSTFACH_HINWEIS_TAKT_MS);
}

function postfachArbeitsbereich(): string {
  return vscode.workspace.workspaceFile?.toString()
    ?? vscode.workspace.workspaceFolders?.[0]?.uri.toString()
    ?? 'ohne-ordner';
}

async function pruefePostfach(): Promise<void> {
  if (Date.now() < postfachPauseBis) return;
  // Kommt der Wecker des Stroms, waehrend ein Abruf laeuft: danach gleich nochmal.
  if (postfachLaeuft) { postfachNochmal = true; return; }
  postfachLaeuft = true;
  try {
    const config = vscode.workspace.getConfiguration('cachly');
    if (!config.get<boolean>('postfach.hinweis', true)) return;
    const apiKey = config.get<string>('apiKey', '');
    const instanceId = await getEffectiveInstanceId();
    if (!isValidApiKey(apiKey) || !instanceId) return;
    const baseUrl = apiBaseUrl(config);
    const an = postfachNameFuer(programmName(vscode.env.appName), config.get<string>('postfach.name', ''));
    const leser = hinweisLeser(vscode.env.machineId, postfachArbeitsbereich());

    let liste: PostfachNachricht[] = [];
    try {
      const body = await apiGet(`${baseUrl}${abrufPfad(instanceId, an, leser)}`, apiKey) as { nachrichten?: PostfachNachricht[] } | null;
      liste = Array.isArray(body?.nachrichten) ? body!.nachrichten! : [];
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 0;
      if (status === 401 || status === 403 || status === 404) {
        postfachPauseBis = Date.now() + POSTFACH_FEHLER_PAUSE_MS;
        log(`postfach: HTTP ${status}, pause 30 min`);
      }
      const grund = hilfeZuFehler(e);
      if (grund) void meldeAbweisung(grund);
      return;
    }

    const neu = neuePost(liste, an, postfachGezeigt);
    const art = zeigeArt(config.get<boolean>('quietMode', false), neu.length);
    if (art === 'keine') return;
    for (const n of neu) postfachGezeigt.add(n.id as string);
    log(`postfach: ${neu.length} new message(s) for ${an} (${art})`);

    if (art === 'statusleiste') {
      // Ruhemodus: kein Popup und keine Quittung (der Mensch hat sie nicht gesehen).
      vscode.window.setStatusBarMessage(neu.length === 1 ? hinweisText(neu[0], an) : sammelText(neu, an), 5 * 60_000);
      return;
    }

    const kopiere = (auswahl: PostfachNachricht[]) => {
      void vscode.env.clipboard.writeText(chatText(auswahl, an)).then(() => {
        vscode.window.setStatusBarMessage('$(clippy) cachly: message copied. Paste it into your chat.', 5000);
      });
    };
    // "Open in chat" steht vorn und ist damit der Hauptknopf. Es fuellt nur das
    // Eingabefeld; gesendet wird nichts. Ohne Chat-Befehl: Zwischenablage.
    const imChat = (auswahl: PostfachNachricht[]) => {
      void oeffneImChat(chatText(auswahl, an), {
        alleBefehle: () => vscode.commands.getCommands(true),
        fuehreAus: (befehl, ...args) => vscode.commands.executeCommand(befehl, ...args),
        schreibeZwischenablage: (t) => vscode.env.clipboard.writeText(t),
        statusHinweis: (t, ms) => { vscode.window.setStatusBarMessage(t, ms); },
      });
    };
    if (art === 'sammel') {
      void vscode.window.showInformationMessage(sammelText(neu, an), 'Open all in chat', 'Copy all for chat', 'Dismiss')
        .then((wahl) => {
          if (wahl === 'Open all in chat') imChat(neu);
          else if (wahl === 'Copy all for chat') kopiere(neu);
        });
    } else {
      for (const n of neu) {
        void vscode.window.showInformationMessage(hinweisText(n, an), 'Open in chat', 'Copy for chat', 'Dismiss')
          .then((wahl) => {
            if (wahl === 'Open in chat') imChat([n]);
            else if (wahl === 'Copy for chat') kopiere([n]);
          });
      }
    }

    const q = quittung(instanceId, an, leser, neu.map((n) => n.id as string));
    try { await apiPost(`${baseUrl}${q.pfad}`, apiKey, q.body); } catch (e) { log(`postfach: receipt failed: ${String(e)}`); }
  } catch (e) {
    log(`postfach: ${String(e)}`);
  } finally {
    postfachLaeuft = false;
    if (postfachNochmal) { postfachNochmal = false; void pruefePostfach(); }
  }
}

// ── Der stille Nutzer: ab der ersten Lektion einen Knopf zum Verknuepfen zeigen ──
//
// ─── DER FALL, DEN DAS HIER SCHLIESST ────────────────────────────────────────
//
// Der Sofort-Test (silentAutoSetup, Schritt 2) ist absichtlich klickfrei: Kein
// Konto, keine Adresse, sofort ein Brain. Genau das erzeugt aber Nutzer, die
// niemand erreichen kann. Ihre Adresse lautet <uuid>@trial.cachly.dev, und
// isLikelyTestEmail im Backend sortiert sie aus jeder Rundmail aus.
//
// Gemessen am 13.08.2026 in der Produktionsdatenbank: Der aktivste Nutzer des
// Tages war ein solcher Sofort-Test — 400 Lektionen an einem Tag, 1370 seit
// dem 12.07., taeglich in Benutzung. Er bekommt weder die Warnung vor dem
// Testende noch einen Hinweis, wenn sein Speicher voll laeuft. Der wertvollste
// Nutzer, den cachly hatte, war unerreichbar.
//
// ─── WARUM AN DIESER STELLE ──────────────────────────────────────────────────
//
// Die Zahl kommt aus fetchBrainHealth, also vom Server — nicht aus einem
// eigenen Zaehler in der Erweiterung. Ein zweiter Zaehler waere eine zweite
// Wahrheit: Er wuerde Lektionen uebersehen, die ueber MCP oder die
// Weboberflaeche entstanden sind, und beim Neuaufsetzen der Erweiterung wieder
// bei null anfangen.
//
// ─── WANN ER SCHWEIGT ────────────────────────────────────────────────────────
//
// Bei einem verknuepften Konto (cky_live_) und im Notbetrieb (dann ist die API
// nicht erreichbar und Verknuepfen wuerde ohnehin scheitern) gibt es keinen Knopf.
//
// 16.12.2026: Kein Fenster mehr mit "Spaeter"-Pause von 14 Tagen. Der Knopf steht
// dauerhaft in der Statusleiste (adresseCtaFaellig, lib/adresse.ts), bis das Konto
// verknuepft ist. Er stoert nicht, und wer ihn sieht, kann jederzeit klicken.
// Die Schwelle ist ADRESSE_SCHWELLE in lib/adresse.ts (1 Lektion).

/** Einmal je Brain: wann der Knopf zum ersten Mal sichtbar war (Trichter-Ereignis). */
const ADRESSE_CTA_MARKE = 'cachly.addressCtaShown';

async function merkeAdresseCta(lessons: number): Promise<void> {
  if (!extensionContext) return;
  if (extensionContext.globalState.get<boolean>(ADRESSE_CTA_MARKE, false)) return;
  await extensionContext.globalState.update(ADRESSE_CTA_MARKE, true);
  const config = vscode.workspace.getConfiguration('cachly');
  trackVSCodeEvent('vscode_address_prompt_shown', {
    apiKey: config.get<string>('apiKey', ''),
    instanceId: config.get<string>('instanceId', ''),
    once: true,
  });
  log(`link-account CTA shown (lessons: ${lessons})`);
}

function zeigeAdresseInStatusleiste(): void {
  const server = serverAdresse();
  if (server.art !== 'unbrauchbar') return;
  statusBarItem.text = '$(warning) cachly: check server address';
  statusBarItem.tooltip = new vscode.MarkdownString(`**🔌 ${adressHinweis(server.grund)}**\n\n_Click to fix it._`);
  statusBarItem.command = 'cachly.fixConnection';
  statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
  statusBarItem.show();
}

/** So lange steht eine Quittung in der Statusleiste. */
const QUITTUNG_MS = 10_000;

/** Was seit dem letzten Blick auf dieses Brain zurueckkam. undefined: Es ist der erste, oder die Antwort taugt nicht. */
function seitDemLetztenBlick(h: BrainHealth): TopLesson[] | undefined {
  if (h.status !== 'healthy' && h.status !== 'empty') return undefined;
  const vorher = letzterBlick && letzterBlick.instanz === h.instanz ? letzterBlick.abrufe : undefined;
  letzterBlick = { instanz: h.instanz, abrufe: abrufStand(h.topLessons) };
  return vorher && zurueckSeit(vorher, h.topLessons);
}

/** Der erste echte Treffer in diesem Editor traegt den Hinweis auf das Panel. Ergebnis: Stand die Meldung da? */
async function zeigeErstenTreffer(h: BrainHealth): Promise<boolean> {
  const { hier } = trenneFuer(h.topLessons.filter((l) => !istPost(l.topic) && l.recall_count > 0), {}, h);
  const zeile = quittungsZeile(hier);
  return zeile ? zeigePanelHinweis(`🧠 First Brain hit! ${zeile}.`) : false;
}

/**
 * Es kam etwas zurueck: beim ersten Mal mit dem Hinweis auf das Panel, sonst eine Zeile in der Statusleiste. Was in einem
 * anderen Projekt abgerufen wurde, gehoert in dessen Fenster. Beim Start gibt es noch keinen Vergleich, da spricht
 * showStartupBriefing.
 */
async function meldeZurueck(h: BrainHealth, zurueck: TopLesson[]): Promise<void> {
  if (await zeigeErstenTreffer(h)) return;
  const zeile = quittungsZeile(trenneFuer(zurueck, {}, h).hier);
  if (zeile) vscode.window.setStatusBarMessage(`$(brain) ${zeile}`, QUITTUNG_MS);
}

/** Aus welcher Sicht die Zahlen der Statusleiste gelten, falls es im Brain noch andere Projekte gibt. */
function statusBereich(h: BrainHealth): StatusBereich | undefined {
  const k = fensterBereich(fenster(), projektQuellen(h));
  if (!k) return undefined;
  const lektionen = h.topLessons.filter((l) => !istPost(l.topic));
  return {
    projekt: k.eigen[0], woanders: trenne(lektionen, k).woanders,
    ...(h.topLessons.length >= LISTE_MAX ? { angesehen: lektionen.length } : {}),
  };
}

/** `still`: Die Erweiterung hat eben selbst abgerufen und es schon gesagt. Der neue Stand gilt ohne zweite Quittung. */
async function updateStatusBar(still = false) {
  try {
    if (neueAdresseTimer) return; // gleich gilt die neue Adresse, dann beginnt alles neu
    if (serverAdresse().art === 'unbrauchbar') { zeigeAdresseInStatusleiste(); return; }
    // Never-connected state: a fresh install has no apiKey/instance. fetchBrainHealth
    // would report 'unreachable' (→ "OFFLINE"), which wrongly reads as a network blip.
    // Show a loud, friendly "Connect your Brain" instead so nobody sits in silence.
    const cfg0 = vscode.workspace.getConfiguration('cachly');
    const hasKey = isValidApiKey(cfg0.get<string>('apiKey', ''));
    const hasInstance = !!(await getEffectiveInstanceId());
    if (!hasKey || !hasInstance) {
      statusBarItem.text = '$(plug) Connect your Brain';
      statusBarItem.tooltip = new vscode.MarkdownString(
        `**🧠 cachly is installed — but not connected yet**\n\n` +
          `Click to connect your Brain (one browser click). Then your AI gets persistent ` +
          `memory, automatic learning from your fixes, and a briefing at the start of every session.`,
      );
      statusBarItem.command = 'cachly.setup';
      statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
      statusBarItem.show();
      return;
    }

    const health = await fetchBrainHealth();

    // Cold-start guard: an empty-handed fetch (network still down, instance
    // waking, transient zeroed stats) must not repaint real counters as zeros.
    const snapshot = extensionContext?.globalState.get<HealthSnapshot>(LAST_GOOD_HEALTH_KEY);
    const cameBackEmpty = health.lessons === 0 && health.totalRecalls === 0
      && (health.status === 'unreachable' || health.status === 'degraded' || health.status === 'empty');
    let showingSnapshot = false;
    if (cameBackEmpty && snapshot && (snapshot.lessons > 0 || snapshot.totalRecalls > 0)) {
      health.lessons = snapshot.lessons;
      health.totalRecalls = snapshot.totalRecalls;
      health.recallLimit = snapshot.recallLimit;
      health.status = 'degraded';
      showingSnapshot = true;
    } else if (health.lessons > 0 || health.totalRecalls > 0) {
      const next: HealthSnapshot = {
        lessons: health.lessons,
        totalRecalls: health.totalRecalls,
        recallLimit: health.recallLimit,
        ts: Date.now(),
      };
      void extensionContext?.globalState.update(LAST_GOOD_HEALTH_KEY, next);
    }
    lastHealth = health;
    const zurueck = seitDemLetztenBlick(health);

    if (health.status === 'setup_needed') {
      const grund = health.abweisung ?? 'rejected';
      const hilfe = hilfeZu(grund, false);
      statusBarItem.text = `$(warning) Brain: ${hilfe.kurz}`;
      statusBarItem.tooltip = new vscode.MarkdownString(`**🔐 ${hilfe.satz}**\n\n_Click to fix it._`);
      statusBarItem.command = 'cachly.fixConnection';
      statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
      statusBarItem.show();
      void meldeAbweisung(grund);
      return;
    }

    if (health.status === 'empty') {
      statusBarItem.text = '$(brain) Brain: ready';
      statusBarItem.tooltip = new vscode.MarkdownString(
        `**🧠 Brain is ready and listening**\n\n` +
        `No lessons yet — that's normal for a fresh setup.\n\n` +
        `Just code as usual. The brain learns automatically from repeated patterns, ` +
        `bug-fix commits, and lessons you save with **Cachly: Save Lesson**.\n\n` +
        `_Click to open Brain Health._`,
      );
      statusBarItem.command = 'cachly.showBrainHealth';
      statusBarItem.backgroundColor = undefined;
      statusBarItem.show();
      return;
    }

    if (health.status === 'unreachable') {
      const offlineCount = extensionContext?.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []).length ?? 0;
      const offlineSuffix = offlineCount > 0 ? ` · ${offlineCount} offline` : '';
      statusBarItem.text = `$(error) Brain: OFFLINE${offlineSuffix}`;
      statusBarItem.tooltip = new vscode.MarkdownString(
        `**🧠 Brain unreachable**\n\n` +
        (offlineCount > 0
          ? `${offlineCount} lesson${offlineCount === 1 ? '' : 's'} queued locally — they'll sync automatically when the connection is back.\n\n`
          : `Your editor can't reach the Brain right now.\n\n`) +
        `This is usually a temporary network blip or a provisioning instance.\n\n` +
        `_Click to open Brain Health and check the connection._`,
      );
      statusBarItem.command = 'cachly.showBrainHealth';
      statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
    } else {
      const icon = health.status === 'healthy' ? '$(brain)' : '$(warning)';
      // Nur Gezaehltes, keine Schaetzung (lib/statusZeile.ts).
      const zahlen = { lektionen: health.lessons, abrufe: health.totalRecalls, grenze: health.recallLimit };
      statusBarItem.text = `${icon} ${statusText(zahlen)}`;
      statusBarItem.tooltip = new vscode.MarkdownString([
        statusErklaerung(zahlen, statusBereich(health)),
        istSofortTestSchluessel(cfg0.get<string>('apiKey', ''))
          && '🔗 _Unlinked test Brain: run **Cachly: Link Account** for dashboard access and cross-machine sync._',
        health.status === 'degraded' && (showingSnapshot
          ? '⚠️ _Showing last known counts, reconnecting to your Brain…_'
          : '⚠️ _Degraded: brain is reachable but some features are slow._'),
        '_Click to open the Brain panel._',
      ].filter(Boolean).join('\n\n'));
      statusBarItem.command = 'cachly.showBrainHealth';
      statusBarItem.backgroundColor = health.status === 'degraded'
        ? new vscode.ThemeColor('statusBarItem.warningBackground')
        : undefined;
    }
    // Dauerhafter Hinweis "Link account" (Sofort-Test ohne Konto, mindestens 1 Lektion).
    // Ein Klick oeffnet das Brain-Panel, dort steht der Verknuepfen-Knopf. Der Hinweis
    // verschwindet erst mit dem verknuepften Konto.
    if (health.status !== 'unreachable' && adresseCtaFaellig({ lessons: health.lessons, imNotbetrieb: showingSnapshot, apiKey: cfg0.get<string>('apiKey', '') })) {
      statusBarItem.text += ' · 🔗 Link account';
      void merkeAdresseCta(health.lessons);
    }
    statusBarItem.show();

    if (zurueck && !still) void meldeZurueck(health, zurueck).catch((e: Error) => log('receipt failed', e.message));
  } catch {
    statusBarItem.text = '$(brain) Brain: setup needed';
    statusBarItem.tooltip = new vscode.MarkdownString(
      `**🧠 Brain not connected**\n\n` +
      `Couldn't read your Brain — usually means setup isn't finished yet.\n\n` +
      `_Click to run setup and connect your Brain._`,
    );
    statusBarItem.command = 'cachly.setup';
    statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
    statusBarItem.show();
  }
}

// ── Projekt-Trennung ──────────────────────────────────────────────────────────
//
// Ein Brain, mehrere Projekte: Was hier gespeichert wird, traegt sein Projekt, und Lektionen anderer Projekte stehen
// bei einer Datei nur in der Zaehlung (lib/projektBereich.ts). Die Ansicht "Lessons" zeigt immer alle.

/** Das Fenster, aus dessen Sicht getrennt wird. Ohne Angabe gilt die offene Datei. */
function fenster(datei?: string): Fenster {
  const aktiv = vscode.window.activeTextEditor?.document.uri;
  return {
    datei: datei ?? (aktiv?.scheme === 'file' ? aktiv.fsPath : undefined),
    ordner: (vscode.workspace.workspaceFolders ?? []).filter(({ uri }) => uri.scheme === 'file').map(({ uri }) => uri.fsPath),
  };
}

/** Wer die Namen anderer Projekte kennt: dieses Brain und das Register auf diesem Rechner. */
const projektQuellen = (h = lastHealth) => ({ heim: os.homedir(), lektionen: h?.topLessons, gebunden: h?.gebunden });

function trenneFuer<L extends ProjektLektion>(lektionen: L[], { datei, frage }: { datei?: string; frage?: string } = {}, h = lastHealth): Getrennt<L> {
  return trenne(lektionen, lektionen.length ? fensterBereich(fenster(datei), projektQuellen(h)) : null, frage);
}

/** Feld `projekt` fuer POST /learn, leer ausserhalb eines Git-Projekts. `ort`: die Datei oder der Ordner, um den es geht. */
const stempel = (lektion: ProjektLektion, ort?: string): { projekt?: ProjektStempel } => stempelFuer(fenster(ort), lektion, projektQuellen());

// ── Brain Health fetch ────────────────────────────────────────────────────────

async function fetchBrainHealth(): Promise<BrainHealth> {
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const baseUrl = apiBaseUrl(config);

  const result: BrainHealth = {
    instanz: instanceId,
    lessons: 0, contexts: 0, lastSession: null,
    status: 'unreachable', tier: 'unknown',
    totalRecalls: 0, recallLimit: -1,
    topLessons: [], topics: [],
    memoryUsedBytes: 0, memoryLimitBytes: 0, memoryUsedPct: 0,
    iqBoostPct: 0, teamAuthors: [], crystal: null,
    pendingLessons: extensionContext?.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []).length ?? 0,
    goodwillMessage: null,
    notice: null,
    insights: null,
  };

  if (!isValidApiKey(apiKey) || !instanceId || serverAdresse(config).art === 'unbrauchbar') return result;
  result.testBrain = istSofortTestSchluessel(apiKey);

  // Instance fetch with one transient-retry — a single network blip or slow
  // container restart must not flip the status bar to OFFLINE permanently.
  type InstanzAntwort = { tier?: string; bound_projects?: GebundeneProjekte } | null;
  const fetchInstOnce = () => apiGet(`${baseUrl}/api/v1/instances/${instanceId}`, apiKey) as Promise<InstanzAntwort>;
  let instData: InstanzAntwort = null;
  try {
    instData = await fetchInstOnce();
  } catch (e1) {
    const status = e1 instanceof HttpError ? e1.status : 0;
    const grund = hilfeZuFehler(e1);
    if (grund) { result.status = 'setup_needed'; result.abweisung = grund; return result; }
    if (status === 404) {
      // Schluessel angenommen, Instanz weg: kein zweiter Versuch, sondern die gemeinsame Regel.
      void behandleBrainWeg(baseUrl, apiKey, instanceId, '', grundAusFehler(e1));
      return result;
    }
    try {
      await new Promise((r) => setTimeout(r, 1200));
      instData = await fetchInstOnce();
    } catch { return result; }
  }
  if (instData !== null && instData !== undefined) {
    result.status = 'healthy';
    if (instData.tier) { result.tier = instData.tier; }
    if (Array.isArray(instData.bound_projects)) result.gebunden = instData.bound_projects;
  }

  // Memory fetch with one transient-retry to avoid showing "Degraded" on a single network blip.
  const fetchMemOnce = () => apiGet(`${baseUrl}/api/v1/instances/${instanceId}/memory`, apiKey) as Promise<MemoryData | null>;
  let memData: MemoryData | null = null;
  let memErr: unknown = null;
  try {
    memData = await fetchMemOnce();
  } catch (e1) {
    memErr = e1;
    // 401/403 → auth/setup problem, no point retrying.
    const status = e1 instanceof HttpError ? e1.status : 0;
    if (status !== 401 && status !== 403) {
      try {
        await new Promise((r) => setTimeout(r, 800));
        memData = await fetchMemOnce();
        memErr = null;
      } catch (e2) { memErr = e2; }
    }
  }
  if (memData) {
    result.lessons = memData.lesson_count ?? 0;
    result.contexts = memData.context_count ?? 0;
    result.topics = memData.topics ?? [];
    result.topLessons = (memData.top_lessons ?? []).filter((l) => typeof l?.topic === 'string');
    result.memoryUsedBytes = memData.memory_used_bytes ?? 0;
    result.memoryLimitBytes = memData.memory_limit_bytes ?? 0;
    result.memoryUsedPct = memData.memory_used_pct ?? 0;
    result.totalRecalls = memData.total_recall_count
      ?? result.topLessons.reduce((s, l) => s + (l.recall_count ?? 0), 0);
    result.recallLimit = memData.recall_limit ?? -1;
    result.goodwillMessage = memData.goodwill_message || null;
    result.notice = memData.notice || null;
    result.iqBoostPct = memData.iq_boost_pct ?? 0;
    result.teamAuthors = memData.team_authors ?? [];
    result.crystal = memData.crystal ?? null;
    if (memData.last_session) {
      result.lastSession = memData.last_session.summary ?? memData.last_session.focus ?? null;
    }
    // Differentiate empty-but-healthy from real degradation so the UI can guide the user.
    if (result.lessons === 0 && result.totalRecalls === 0) {
      result.status = 'empty';
    }
  } else if (memErr) {
    const grund = hilfeZuFehler(memErr);
    result.status = grund ? 'setup_needed' : 'degraded';
    if (grund) result.abweisung = grund;
  }

  // Insights (best-effort — graceful 404/error means endpoint not yet available)
  try {
    const insightsData = await apiGet(`${baseUrl}/api/v1/insights`, apiKey) as BrainInsights | null;
    if (insightsData && typeof insightsData.recalls_total === 'number') {
      result.insights = insightsData;
    }
  } catch { /* insights endpoint unavailable — ignore */ }

  return result;
}

// ── Brain Doctor — actionable connection diagnostics ──────────────────────────
// Runs a sequence of checks and writes a ✓/✗ report to the output channel, then
// shows a one-line summary with Connect/Show-Logs buttons. This is the single
// place a confused user is sent to when the status bar is red — it tells them
// exactly which link in the chain is broken instead of a generic "OFFLINE".

interface DoctorCheck { label: string; ok: boolean; detail: string; }

async function runBrainDoctor(): Promise<void> {
  if (neueAdresseTimer) uebernimmNeueAdresse();
  const ch = getOutputChannel();
  ch.show(true);
  const checks: DoctorCheck[] = [];
  const config = vscode.workspace.getConfiguration('cachly');
  const server = serverAdresse(config);
  const baseUrl = server.url;
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();

  ch.appendLine('');
  ch.appendLine('═══════════════════════════════════════════════');
  ch.appendLine(`  Cachly Brain Doctor — ${new Date().toLocaleString()}`);
  ch.appendLine('═══════════════════════════════════════════════');

  // 1. API key present + well-formed
  if (!apiKey) {
    checks.push({ label: 'API key', ok: false, detail: 'not set (cachly.apiKey is empty) — run "Cachly: Connect Brain"' });
  } else if (!isValidApiKey(apiKey)) {
    checks.push({ label: 'API key', ok: false, detail: 'malformed — expected cky_live_… / cky_trial_… / cky_test_…' });
  } else {
    checks.push({ label: 'API key', ok: true, detail: `present (${apiKey.slice(0, 12)}…)` });
  }

  // 2. Instance id present + well-formed
  if (!instanceId) {
    checks.push({ label: 'Instance id', ok: false, detail: 'not set — run "Cachly: Connect Brain" to provision one' });
  } else if (!isValidInstanceId(instanceId)) {
    checks.push({ label: 'Instance id', ok: false, detail: `not a valid UUID: "${instanceId}"` });
  } else {
    checks.push({ label: 'Instance id', ok: true, detail: instanceId });
  }

  ch.appendLine(saeubere(`  base URL: ${server.art === 'unbrauchbar' ? 'not usable' : baseUrl}`));
  ch.appendLine('');
  if (server.art === 'unbrauchbar') {
    checks.push({ label: 'Server address', ok: false, detail: adressHinweis(server.grund) });
  }

  // 3. Live instance fetch (only if we have both credentials)
  let instanceStatus: BrainStatus = 'unreachable';
  if (server.art === 'unbrauchbar') {
    checks.push({ label: 'Instance reachable', ok: false, detail: 'skipped: no usable server address' });
  } else if (apiKey && instanceId) {
    const t0 = Date.now();
    try {
      await apiGet(`${baseUrl}/api/v1/instances/${instanceId}`, apiKey);
      const ms = Date.now() - t0;
      instanceStatus = 'healthy';
      checks.push({ label: 'Instance reachable', ok: true, detail: `HTTP 200 in ${ms}ms` });
    } catch (e) {
      const ms = Date.now() - t0;
      const status = e instanceof HttpError ? e.status : 0;
      instanceStatus = classifyInstanceError(status);
      const grund = hilfeZuFehler(e);
      const why = grund ? hilfeZu(grund, false).satz
        : status === 404 ? 'instance not found for this key — stale or foreign instance id'
          : status === 0 ? `network error: ${(e as Error).message}`
            : `HTTP ${status}`;
      checks.push({ label: 'Instance reachable', ok: false, detail: `${why} (${ms}ms)` });
    }
  } else {
    checks.push({ label: 'Instance reachable', ok: false, detail: 'skipped — missing credentials' });
  }

  // 4. Live memory fetch
  if (apiKey && instanceId && instanceStatus === 'healthy') {
    const t0 = Date.now();
    try {
      await apiGet(`${baseUrl}/api/v1/instances/${instanceId}/memory`, apiKey);
      checks.push({ label: 'Memory readable', ok: true, detail: `HTTP 200 in ${Date.now() - t0}ms` });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 0;
      checks.push({ label: 'Memory readable', ok: false, detail: status ? `HTTP ${status}` : `network error: ${(e as Error).message}` });
    }
  } else {
    checks.push({ label: 'Memory readable', ok: false, detail: 'skipped — instance not reachable' });
  }

  // Report
  for (const c of checks) {
    ch.appendLine(saeubere(`  ${c.ok ? '✓' : '✗'}  ${c.label}: ${c.detail}`));
  }
  ch.appendLine('═══════════════════════════════════════════════');

  const failed = checks.filter((c) => !c.ok);
  if (failed.length === 0) {
    ch.appendLine('  Result: ✓ Brain is healthy.');
    void vscode.window.showInformationMessage('Cachly Brain Doctor: everything looks healthy ✓');
    return;
  }

  ch.appendLine(`  Result: ✗ ${failed.length} problem(s) found — see above.`);
  const needsSetup = !apiKey || !instanceId || instanceStatus === 'setup_needed' || instanceStatus === 'not_found';
  const buttons = server.art === 'unbrauchbar' ? [ADRESSE_KNOPF, 'Show Logs']
    : needsSetup ? ['Connect Brain', 'Show Logs'] : ['Show Logs'];
  const choice = await vscode.window.showWarningMessage(
    `Cachly Brain Doctor found ${failed.length} problem(s): ${failed.map((f) => f.label).join(', ')}.`,
    ...buttons,
  );
  if (choice === 'Connect Brain') { void vscode.commands.executeCommand('cachly.setup'); }
  else if (choice === ADRESSE_KNOPF) { void vscode.commands.executeCommand('workbench.action.openSettings', 'cachly.apiUrl'); }
  else if (choice === 'Show Logs') { ch.show(true); }
}

// ── Chat participant: @cachly ─────────────────────────────────────────────────
// Brings the Brain into the native Chat view. Subcommands:
//   @cachly /recall <query>  → search lessons        @cachly /status → health
//   @cachly /save <lesson>   → store a lesson         @cachly /doctor → diagnose
// A bare "@cachly <text>" defaults to recall so it's useful with zero ceremony.

/** `scope=all` (auch `scope="all"`) irgendwo in der Frage an @cachly. */
const ALLE_PROJEKTE = /(^|\s)scope=(["']?)all\2(?=\s|$)/i;

/** Eine Lektion aus POST /recall. Aeltere Server schicken `lessons`, und `projekt` fehlt ihnen. */
interface RecallTreffer { topic: string; what_worked: string; outcome: string; tags?: string[]; projekt?: ProjektStempel }
type RecallAntwort = { top_lessons?: RecallTreffer[]; lessons?: RecallTreffer[] } | undefined;

function registerChatParticipant(context: vscode.ExtensionContext): void {
  // chat API is only present on VS Code ≥ 1.85; guard so older hosts (or
  // environments without it) don't crash on activate.
  const chatApi = (vscode as unknown as { chat?: typeof vscode.chat }).chat;
  if (!chatApi?.createChatParticipant) {
    log('Chat API unavailable — skipping @cachly participant registration');
    return;
  }

  const handler: vscode.ChatRequestHandler = async (request, _ctx, stream, _token) => {
    if (neueAdresseTimer) uebernimmNeueAdresse();
    const config = vscode.workspace.getConfiguration('cachly');
    const apiKey = config.get<string>('apiKey', '');
    const instanceId = await getEffectiveInstanceId();
    const server = serverAdresse(config);
    const baseUrl = server.url;

    if (server.art === 'unbrauchbar') {
      stream.markdown(`⚠️ ${adressHinweis(server.grund)}`);
      stream.button({ command: 'workbench.action.openSettings', title: ADRESSE_KNOPF, arguments: ['cachly.apiUrl'] });
      return {};
    }
    if (!apiKey || !instanceId) {
      stream.markdown('🧠 Your Brain isn\'t connected yet. ');
      stream.button({ command: 'cachly.setup', title: 'Connect Brain' });
      return {};
    }
    if (!isValidApiKey(apiKey)) {
      stream.markdown('⚠️ API key looks malformed (expected `cky_live_…`). Check your settings.');
      return {};
    }

    const command = request.command;
    const prompt = request.prompt.trim();

    if (command === 'doctor') {
      stream.markdown('Running Brain Doctor — see the **Cachly Brain** output channel for the full report.\n\n');
      stream.button({ command: 'cachly.diagnose', title: 'Open Brain Doctor' });
      return {};
    }

    if (command === 'status') {
      const h = await fetchBrainHealth();
      stream.markdown(
        `### 🧠 Brain status: \`${h.status}\`\n\n` +
        `- **Lessons:** ${h.lessons}\n` +
        `- **Contexts:** ${h.contexts}\n` +
        `- **Recalls this month:** ${h.totalRecalls}\n` +
        `- **Tier:** ${h.tier}\n` +
        (h.lastSession ? `- **Last session:** ${h.lastSession}\n` : ''),
      );
      return {};
    }

    if (command === 'save') {
      if (!prompt) {
        stream.markdown('Tell me what to remember, e.g. `@cachly /save Always run go build ./... before pushing`.');
        return {};
      }
      try {
        const lektion = saeubere(prompt);
        const topic = lektion.slice(0, 60);
        await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/learn`, apiKey, {
          topic,
          outcome: 'success',
          what_worked: lektion,
          source: 'vscode-chat',
          ...stempel({ topic }),
        });
        stream.markdown(`✓ Saved to your Brain: _${lektion}_`);
      } catch (e) {
        const warum = istLektionAbgelehnt(e) ? abweisungText(e)
          : istNurLesen(e) ? 'the access of this key has ended. Reading still works, saving needs a free account or a new sign-in (run "Cachly: Link Account").'
          : saeubere((e as Error).message);
        stream.markdown(`✗ Couldn't save: ${warum}`);
      }
      return {};
    }

    // Default + /recall → semantic recall. scope=all wie smart_recall(scope="all"): auch Lektionen anderer Projekte.
    const alles = ALLE_PROJEKTE.test(prompt);
    const query = prompt.replace(ALLE_PROJEKTE, ' ').trim() || (vscode.window.activeTextEditor
      ? path.basename(vscode.window.activeTextEditor.document.fileName)
      : '');
    if (!query) {
      stream.markdown('What should I recall? Try `@cachly /recall hydration mismatch` or just `@cachly <topic>`.');
      return {};
    }
    try {
      const limit = 8;
      const res = await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/recall`, apiKey, {
        source: 'vscode-chat',
        query,
        limit,
      }) as RecallAntwort;
      // The /recall endpoint returns `top_lessons` (not `lessons`); keep `lessons`
      // as a fallback in case the API shape changes.
      const gefunden = res?.top_lessons ?? res?.lessons ?? [];
      const { hier: allLessons, woanders } = alles ? { hier: gefunden, woanders: new Map<string, RecallTreffer[]>() } : trenneFuer(gefunden, { frage: query });
      const weg = ausgeblendet(woanders);
      if (allLessons.length === 0) {
        stream.markdown(weg
          ? `No lessons of this project for **${query}** · ${weg}. To see them: \`@cachly scope=all ${query}\``
          : `No lessons found for **${query}** yet. Save one with \`@cachly /save …\`.`);
        return {};
      }
      // The endpoint ignores `limit` and returns every lesson; cap client-side.
      const lessons = allLessons.slice(0, limit);
      // Echter Recall mit Treffern aus @cachly: Pfad der Erweiterung, nicht des MCP-Servers.
      meldeRecallTreffer('extension_native_recall', lessons.length, instanceId);
      const more = allLessons.length - lessons.length;

      // Lesson bodies can contain raw markdown (---, #, code, YAML), URL-encoded
      // junk, and newlines. Sanitize to a single-line plain-text preview so the
      // chat output never renders stray headings or horizontal rules.
      const preview = (s: string): string => {
        let t = (s ?? '').replace(/\s+/g, ' ').trim();
        try { t = decodeURIComponent(t); } catch { /* leave as-is if not valid */ }
        t = t.replace(/[`*_#>|]/g, ''); // strip markdown control chars
        return t.length > 140 ? t.slice(0, 140).trimEnd() + '…' : t;
      };

      stream.markdown(`🧠 ${quittungsZeile(lessons, woanders) || `**${lessons.length}** lesson${lessons.length === 1 ? '' : 's'} for **${query}**`}\n\n`);
      let injectedText = '';
      for (const l of lessons) {
        const body = preview(l.what_worked);
        const line = `- **${l.topic}** _(${l.outcome})_${body ? ` — ${body}` : ''}\n`;
        injectedText += line;
        stream.markdown(line);
      }
      if (more > 0) {
        stream.markdown(`\n_+${more} more in your Brain._`);
      }
      if (weg) stream.markdown(`\n_To see lessons of every project: \`@cachly scope=all ${query}\`_`);
      // Net-token accounting: these lessons were pushed into the AI's context.
      recordAmbientInjection(estimateTokens(injectedText), lessons.length);
      void updateStatusBar(true);
    } catch (e) {
      stream.markdown(saeubere(`✗ Recall failed: ${(e as Error).message}`));
    }
    return {};
  };

  try {
    const participant = chatApi.createChatParticipant('cachly.brain', handler);
    participant.iconPath = new vscode.ThemeIcon('lightbulb');
    context.subscriptions.push(participant);
    log('@cachly chat participant registered');
  } catch (e) {
    log('Failed to register @cachly chat participant', (e as Error).message);
  }
}

// ── Startup briefing: a visible "welcome back" the moment the editor opens ──────
// The single most tangible wow — surfaces what the Brain holds instead of leaving
// the value invisible. Fires once per activation, only when there's something to
// brief (lessons > 0), so it never nags an empty/unconnected Brain. Opt-out via
// cachly.startupBriefing.
async function showStartupBriefing() {
  const config = vscode.workspace.getConfiguration('cachly');
  if (!config.get<boolean>('startupBriefing', true)) return;
  // quietMode silences every unasked-for popup — the briefing is one of them.
  // The same numbers stay visible in the status bar and the Brain Health panel.
  if (config.get<boolean>('quietMode', false)) return;
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  if (!isValidApiKey(apiKey) || !instanceId) return;
  try {
    const h = await fetchBrainHealth();
    if (!h || (h.lessons ?? 0) === 0) return;
    // Der erste Treffer ersetzt die Begruessung, er kommt nie dazu.
    if (await zeigeErstenTreffer(h)) return;
    startmeldungAm = Date.now();
    const recallLabel =
      h.recallLimit > 0 ? `${h.totalRecalls}/${h.recallLimit} recalls this month` : `${h.totalRecalls} recalls`;
    void vscode.window
      .showInformationMessage(
        `🧠 Welcome back — your Brain has ${h.lessons} lesson${h.lessons === 1 ? '' : 's'} · ${recallLabel}. It's briefing your AI this session.`,
        'Open Brain',
      )
      .then((c) => {
        if (c === 'Open Brain') void showBrainHealthPanel();
      });
  } catch {
    /* non-critical */
  }
}

// Capture a compact WIP context note for the active file — once per session,
// heavily debounced — so the Brain's Context Entries populate from your work
// without needing an MCP agent. POSTs to the /context endpoint.
async function captureWipContext(doc: vscode.TextDocument) {
  const config = vscode.workspace.getConfiguration('cachly');
  if (!config.get<boolean>('autoContext', true)) return;
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const baseUrl = apiBaseUrl(config);
  if (!isValidApiKey(apiKey) || !instanceId) return;
  const fileName = doc.uri.path.split('/').pop() ?? doc.uri.path;
  if (!fileName || capturedContextFiles.has(fileName)) return;
  const firstLine = saeubere(doc.lineCount > 0 ? doc.lineAt(0).text : '').trim().slice(0, 80);
  const content = `EDITING ${fileName}${firstLine ? ` — ${firstLine}` : ''} (${doc.languageId})`;
  try {
    await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/context`, apiKey, {
      key: fileName,
      content,
      ttl: 86400,
    });
    capturedContextFiles.add(fileName);
  } catch {
    /* non-critical */
  }
}

// ── Save Lesson command ───────────────────────────────────────────────────────
// Modes (cachly.lessonSaveMode):
//   auto    – save immediately, no prompts (uses prefill data or empty defaults)
//   confirm – one notification: [Save] [Edit] [Skip]   ← default
//   manual  – full 3-step form (topic → description → outcome)

async function saveLessonCommand(prefillTopic?: string, prefillWhatWorked?: string) {
  if (prefillTopic) prefillTopic = saeubere(prefillTopic);
  if (prefillWhatWorked) prefillWhatWorked = saeubere(prefillWhatWorked);
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const baseUrl = apiBaseUrl(config);
  const saveMode = config.get<string>('lessonSaveMode', 'confirm');

  // ── Helper: persist a lesson (online first, offline fallback) ─────────────
  const persistLesson = async (roherTopic: string, whatWorked: string, outcome: string) => {
    const topic = saeubere(roherTopic); // steht in Meldungen
    const source = prefillTopic ? 'vscode-ambient' : 'vscode-manual';
    const authorName = config.get<string>('authorName', '');
    const herkunft = stempel({ topic });
    let abgelehnt = false;
    let nurLesen = false;
    let brainWeg = false;
    let weggrund: string | undefined;
    if (apiKey && instanceId) {
      try {
        await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/learn`, apiKey, {
          topic, outcome, what_worked: whatWorked, source, ...herkunft,
          ...(authorName ? { author: authorName } : {}),
        });
        schreibenGesperrt = false;
        trackVSCodeEvent('vscode_lesson_saved', { apiKey, instanceId, once: true });
        vscode.window.showInformationMessage(`🧠 Lesson saved: "${topic}"`);
        updateStatusBar();
        return;
      } catch (e) {
        // 409: die API hat die Lektion endgueltig abgelehnt. Nicht in die Warteschlange, einmal melden.
        if (istLektionAbgelehnt(e)) {
          void vscode.window.showWarningMessage(`🧠 Lesson not saved: ${abweisungText(e)}`);
          return;
        }
        // API unreachable — fall through to offline queue
        abgelehnt = istAbgelehnt(e);
        nurLesen = istNurLesen(e);
        brainWeg = abgelehnt && (e as HttpError).status === 404;
        weggrund = grundAusFehler(e);
      }
    }
    // Offline fallback (no Brain connected, or API temporarily down)
    enqueueOfflineLesson({ topic, outcome, what_worked: whatWorked, source, ...herkunft, savedAt: Date.now() });
    const queue = extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []);
    if (brainWeg) {
      // Das Brain ist geloescht, der Schluessel gilt noch. Die Lektion liegt schon in der Warteschlange.
      await behandleBrainWeg(baseUrl, apiKey, instanceId, `Lesson kept on this computer (${queue.length} total). `, weggrund);
    } else if (adresseUnbrauchbar()) {
      vscode.window.setStatusBarMessage(`$(brain) cachly: lesson kept on this computer (${queue.length} total)`, 8000);
    } else if (nurLesen) {
      meldeNurLesen(apiKey, queue.length);
    } else if (abgelehnt) {
      // vscode-4: nicht "wird automatisch erneut versucht" sagen, wenn es nie klappen wird.
      void vscode.window.showWarningMessage(
        `🧠 Lesson kept on this computer (${queue.length} total). The server did not accept your key or Brain, so it cannot be saved there yet.`,
        'Connect Brain',
      ).then(c => { if (c === 'Connect Brain') void setupAICommand(); });
    } else if (!apiKey || !instanceId) {
      void vscode.window.showWarningMessage(
        `🧠 Lesson queued offline (${queue.length} total). Connect a Brain to sync it.`,
        'Connect Brain',
      ).then(c => { if (c === 'Connect Brain') void setupAICommand(); });
    } else {
      vscode.window.showInformationMessage(`🧠 Lesson queued offline (${queue.length} total). Will retry automatically.`);
    }
  };

  // ── Helper: collect all fields via full form ──────────────────────────────
  const collectManual = async (): Promise<{ topic: string; whatWorked: string; outcome: string } | undefined> => {
    const topic = await vscode.window.showInputBox({
      prompt: 'Lesson topic (e.g. deploy:k8s-timeout)',
      value: prefillTopic ?? '',
      placeHolder: 'category:keyword',
    });
    if (!topic) return undefined;
    const whatWorked = await vscode.window.showInputBox({
      prompt: 'What worked? (short description)',
      value: prefillWhatWorked ?? '',
      placeHolder: 'e.g. Increase readinessProbe.failureThreshold to 10',
    });
    if (!whatWorked) return undefined;
    const outcome = await vscode.window.showQuickPick(
      ['success', 'failure', 'partial'],
      { placeHolder: 'Outcome (default: success)' },
    );
    if (!outcome) return undefined;
    return { topic, whatWorked, outcome };
  };

  // ── auto: save immediately, no interaction ────────────────────────────────
  if (saveMode === 'auto') {
    const topic = prefillTopic ?? 'lesson:general';
    const whatWorked = prefillWhatWorked ?? 'Recorded by Cachly ambient learning';
    await persistLesson(topic, whatWorked, 'success');
    return;
  }

  // ── confirm: single notification, one click ───────────────────────────────
  if (saveMode === 'confirm') {
    const topic = prefillTopic ?? 'lesson:general';
    const preview = prefillWhatWorked
      ? prefillWhatWorked.slice(0, 60) + (prefillWhatWorked.length > 60 ? '…' : '')
      : '(no description)';
    const action = await vscode.window.showInformationMessage(
      ohneLinks(`🧠 Save Brain lesson "${topic}"? — ${preview}`),
      'Save',
      'Edit',
      'Skip',
    );
    if (!action || action === 'Skip') return;
    if (action === 'Edit') {
      const fields = await collectManual();
      if (!fields) return;
      await persistLesson(fields.topic, fields.whatWorked, fields.outcome);
      return;
    }
    // Save
    await persistLesson(topic, prefillWhatWorked ?? preview, 'success');
    return;
  }

  // ── manual: full form ─────────────────────────────────────────────────────
  const fields = await collectManual();
  if (!fields) return;
  await persistLesson(fields.topic, fields.whatWorked, fields.outcome);
}

// ── CLS: Compiler Learning Stream ────────────────────────────────────────────

/** The CLS explainer is worth showing once — after that it is just noise. */
const CLS_EXPLAINED_KEY = 'cachly.clsExplained';

/** Make the invisible auto-learning visible AND reviewable. */
async function notifyClsLearned(topic: string, whatWorked: string, lessonContext: string): Promise<void> {
  // Explain auto-learning once per install, then stay in the status bar
  // forever. Repeating it every session taught the user nothing new and just
  // added to the notification pile.
  const explained = extensionContext?.globalState.get<boolean>(CLS_EXPLAINED_KEY, false) ?? false;
  if (explained || !claimInterrupt()) {
    vscode.window.setStatusBarMessage(`$(brain) cachly learned: ${topic}`, 6000);
    return;
  }
  await extensionContext?.globalState.update(CLS_EXPLAINED_KEY, true);
  const action = await vscode.window.showInformationMessage(
    ohneLinks(`🧠 cachly auto-learned "${topic}" — a compiler error disappeared after your edit. This happens quietly from now on.`),
    'Show lesson',
    'Disable auto-learn',
  );
  if (action === 'Show lesson') {
    const panel = vscode.window.createWebviewPanel(
      'cachlyClsLesson',
      `🧠 Auto-learned: ${topic}`,
      vscode.ViewColumn.Beside,
      { enableScripts: false },
    );
    panel.webview.html = buildRecallHtml(topic, [
      { topic, what_worked: whatWorked, outcome: 'success', what_failed: lessonContext },
    ]);
  } else if (action === 'Disable auto-learn') {
    await vscode.workspace.getConfiguration('cachly').update('clsLearning', false, vscode.ConfigurationTarget.Global);
    void vscode.window.showInformationMessage(
      '🧠 cachly: Compiler Learning Stream disabled (cachly.clsLearning). Re-enable it anytime in Settings.',
    );
  }
}

async function handleClsDiagnosticsChange(e: vscode.DiagnosticChangeEvent) {
  const config = vscode.workspace.getConfiguration('cachly');
  // Re-check on every event so "Disable auto-learn" takes effect immediately —
  // the listener registration only reads the setting once at activation.
  if (!config.get<boolean>('clsLearning', true)) return;
  const apiKey = config.get<string>('apiKey', '');
  const baseUrl = apiBaseUrl(config);
  const instanceId = await getEffectiveInstanceId();
  if (!isValidApiKey(apiKey) || !instanceId) return;

  const MAX_TRACK = 50; // cap to avoid memory growth

  for (const uri of e.uris) {
    const uriStr = uri.toString();
    const docs = vscode.workspace.textDocuments;
    const doc = docs.find(d => d.uri.toString() === uriStr);
    const langId = doc?.languageId ?? uri.path.split('.').pop() ?? 'unknown';

    const currentDiags = vscode.languages.getDiagnostics(uri)
      .filter(d => d.severity === vscode.DiagnosticSeverity.Error);

    const currentKeys = new Set(
      currentDiags.map(d => {
        const c = d.code;
        const codeStr = c === undefined ? '' : typeof c === 'object' ? String(c.value) : String(c);
        return `${uriStr}::${codeStr}::${d.message.slice(0, 40)}`;
      }),
    );

    // Add newly appeared errors to tracking map
    for (const diag of currentDiags) {
      if (clsActiveErrors.size >= MAX_TRACK) break;
      const c = diag.code;
      const codeStr = c === undefined ? '' : typeof c === 'object' ? String(c.value) : String(c);
      const key = `${uriStr}::${codeStr}::${diag.message.slice(0, 40)}`;
      if (!clsActiveErrors.has(key)) {
        clsActiveErrors.set(key, {
          message: diag.message,
          source: diag.source ?? '',
          code: codeStr,
          languageId: langId,
          uri: uriStr,
          appearedAt: Date.now(),
        });
      }
    }

    // Find errors that just disappeared for this URI
    const disappeared: ClsTrackedDiag[] = [];
    for (const [key, tracked] of clsActiveErrors) {
      if (tracked.uri === uriStr && !currentKeys.has(key)) {
        disappeared.push(tracked);
        clsActiveErrors.delete(key);
      }
    }

    // Only auto-learn if: the file was recently edited (within 60s) AND error lived ≥ 2s
    const editedThisFile = clsLastEditedUri === uriStr && (Date.now() - clsLastEditTime) < 60_000;
    if (!editedThisFile || disappeared.length === 0) continue;

    for (const diag of disappeared) {
      // Only save if the error was alive for at least 2 seconds (not a transient parse flicker)
      if (Date.now() - diag.appearedAt < 2000) continue;

      const codeStr = diag.code;
      const topic = `fix:${diag.languageId}${codeStr ? `-${codeStr}` : ''}`;
      const fileName = uriStr.split('/').pop() ?? uriStr;
      const meldung = saeubere(diag.message); // vor dem Kuerzen
      const whatWorked = `Fixed "${meldung.slice(0, 100)}" in ${fileName} after edit`;
      const lessonContext = codeStr
        ? `${diag.source ?? diag.languageId} error ${codeStr}: ${meldung.slice(0, 200)}`
        : meldung.slice(0, 200);
      const herkunft = stempel({ topic }, uri.scheme === 'file' ? uri.fsPath : undefined);

      try {
        const clsAuthorName = vscode.workspace.getConfiguration('cachly').get<string>('authorName', '');
        await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/learn`, apiKey, {
          topic,
          outcome: 'success',
          what_worked: whatWorked,
          context: lessonContext,
          severity: 'minor',
          tags: ['cls', 'compiler', diag.languageId, diag.source ?? ''].filter(Boolean),
          source: 'vscode-cls',
          ...herkunft,
          ...(clsAuthorName ? { author: clsAuthorName } : {}),
        });
        trackVSCodeEvent('vscode_cls_lesson_saved', { apiKey, instanceId, once: true });
        void notifyClsLearned(topic, whatWorked, lessonContext);
      } catch {
        // Network or auth failure — queue locally for later sync
        enqueueOfflineLesson({
          topic, outcome: 'success', what_worked: whatWorked,
          context: lessonContext,
          severity: 'minor', tags: ['cls', 'compiler', diag.languageId],
          source: 'vscode-cls', ...herkunft, savedAt: Date.now(),
        });
      }
    }
  }
}

// ── Ambient Learning ──────────────────────────────────────────────────────────

function handleAmbientEdit(e: vscode.TextDocumentChangeEvent) {
  for (const change of e.contentChanges) {
    const added = change.text.trim();
    if (added.length < 15 || /^[\s{}()[\];,]+$/.test(added)) continue;

    const uri = e.document.uri.toString();
    const entry = ambientMap.get(uri) ?? { sampleEdit: '', count: 0, prompted: false };

    if (entry.prompted) continue;

    if (entry.sampleEdit && diceSimilarity(added, entry.sampleEdit) > 0.6) {
      entry.count++;
      if (entry.count >= 3) {
        entry.prompted = true;
        ambientMap.set(uri, entry);
        promptAmbientLesson(e.document, entry.sampleEdit);
        return;
      }
    } else if (added.length > entry.sampleEdit.length) {
      entry.sampleEdit = added;
      entry.count = 1;
    }
    ambientMap.set(uri, entry);
  }
}

async function promptAmbientLesson(doc: vscode.TextDocument, sample: string) {
  const fileName = path.basename(doc.fileName);
  const suggestedTopic = inferTopic(doc.fileName, sample);

  // Gated per file, this asked once per file — i.e. all day long. Saving a
  // lesson is never urgent, so an unaffordable prompt is simply dropped rather
  // than queued: the next repeated pattern will ask again when there is budget.
  if (!claimInterrupt()) return;

  const action = await vscode.window.showInformationMessage(
    ohneLinks(`🧠 You've typed a similar pattern 3× in ${fileName}. Save as a Brain lesson?`),
    'Save Lesson',
    'Not now',
    'Stop asking',
  );
  if (action === 'Save Lesson') {
    saveLessonCommand(suggestedTopic, sample);
  } else if (action === 'Stop asking') {
    await vscode.workspace.getConfiguration('cachly')
      .update('ambientLearning', false, vscode.ConfigurationTarget.Global);
    vscode.window.setStatusBarMessage('$(brain) cachly: ambient learning off (cachly.ambientLearning)', 5000);
  }
}

function inferTopic(filePath: string, _sample: string): string {
  const lower = filePath.toLowerCase();
  if (lower.includes('deploy') || lower.includes('docker') || lower.includes('k8s')) return 'deploy:';
  if (lower.includes('auth') || lower.includes('login')) return 'auth:';
  if (lower.includes('api') || lower.includes('route') || lower.includes('handler')) return 'api:';
  if (lower.includes('test') || lower.includes('spec')) return 'test:';
  if (lower.includes('db') || lower.includes('schema') || lower.includes('migrat')) return 'db:';
  return 'code:';
}

function diceSimilarity(a: string, b: string): number {
  if (a === b) return 1.0;
  if (a.length < 2 || b.length < 2) return 0.0;
  const aBigrams = new Set<string>();
  for (let i = 0; i < a.length - 1; i++) aBigrams.add(a.slice(i, i + 2));
  let match = 0;
  for (let i = 0; i < b.length - 1; i++) {
    if (aBigrams.has(b.slice(i, i + 2))) match++;
  }
  return (2 * match) / (a.length - 1 + b.length - 1);
}

// ── Git-root detection ────────────────────────────────────────────────────────

export async function findGitRoot(filePath: string): Promise<string | undefined> {
  if (!filePath || !path.isAbsolute(filePath)) return undefined;
  // 03.11.2026 (vscode-1): Bekommt die Funktion einen ORDNER (Arbeitsordner ohne offene
  // Datei), muss dieser Ordner selbst zuerst geprueft werden. Mit dirname() begann die
  // Suche eine Ebene zu hoch und fand ein aeusseres Repo statt des geoeffneten Projekts.
  let dir = path.dirname(filePath);
  try {
    const st = await vscode.workspace.fs.stat(vscode.Uri.file(filePath));
    if (st.type & vscode.FileType.Directory) dir = filePath;
  } catch { /* Pfad nicht lesbar: wie eine Datei behandeln */ }
  const root = path.parse(dir).root;
  while (dir !== root) {
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(path.join(dir, '.git')));
      return dir;
    } catch { /* not found, go up */ }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

function validInstanceIdOrEmpty(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return INSTANZ_ID_MUSTER.test(trimmed) ? trimmed : '';
}

async function getEffectiveInstanceId(): Promise<string> {
  const config = vscode.workspace.getConfiguration('cachly');
  const globalId = validInstanceIdOrEmpty(config.get<string>('instanceId', ''));
  const remember = (gelesen: string): string => {
    const id = ersetzteKennungen.get(gelesen) ?? gelesen; // die Datei kann noch das geloeschte Brain nennen
    if (id) lastResolvedInstanceId = id;
    return id;
  };

  const rawActiveUri = vscode.window.activeTextEditor?.document.uri;
  const targetUri =
    rawActiveUri && rawActiveUri.scheme === 'file' && path.isAbsolute(rawActiveUri.fsPath)
      ? rawActiveUri
      : vscode.workspace.workspaceFolders?.[0]?.uri;
  if (!targetUri || targetUri.scheme !== 'file' || !path.isAbsolute(targetUri.fsPath)) {
    return remember(globalId);
  }

  // Multi-root workspace: VS Code scopes settings per folder automatically
  const wsFolder = vscode.workspace.getWorkspaceFolder(targetUri);
  if (wsFolder) {
    const folderConfig = vscode.workspace.getConfiguration('cachly', wsFolder.uri);
    const folderId = validInstanceIdOrEmpty(folderConfig.get<string>('instanceId', ''));
    if (folderId && folderId !== globalId) return remember(folderId);
  }

  // Git-root mapping. The on-disk .vscode/settings.json is the source of truth;
  // the globalState cache is only a fallback for when the file can't be read.
  // (Previously the cache was checked FIRST and never invalidated, so editing
  //  settings.json — e.g. fixing a stale/foreign instance id — had no effect and
  //  the status bar stayed OFFLINE forever. Read-through fixes that.)
  const gitRoot = await findGitRoot(targetUri.fsPath);
  if (gitRoot) {
    // Try reading .vscode/settings.json inside that git root directly (authoritative).
    // NOTE: settings.json is JSONC — use parseJsonc, NOT JSON.parse (which throws
    // on comments/trailing commas and would silently fall back to a stale cache).
    try {
      const raw = await vscode.workspace.fs.readFile(
        vscode.Uri.file(path.join(gitRoot, '.vscode', 'settings.json')),
      );
      const parsed = parseJsonc(Buffer.from(raw).toString('utf8'));
      const rawId = parsed['cachly.instanceId'];
      const id = validInstanceIdOrEmpty(rawId);
      if (id) {
        const m = extensionContext.globalState.get<Record<string, string>>('gitRootInstanceMap', {});
        if (m[gitRoot] !== id) {
          m[gitRoot] = id;
          void extensionContext.globalState.update('gitRootInstanceMap', m);
          log(`instanceId resolved from git-root settings.json: ${id} (was cached: ${m[gitRoot] ?? 'none'})`);
        }
        return remember(id);
      } else if (typeof rawId === 'string' && rawId.trim()) {
        log('ignored invalid cachly.instanceId in git-root .vscode/settings.json');
      }
    } catch (e) {
      log('could not read/parse git-root .vscode/settings.json', (e as Error).message);
    }

    // Fallback: use the cached mapping only when the file is unreadable/missing.
    // But NEVER let a cached id override a valid global setting that differs —
    // that's how a stale/foreign id used to stick (→ 404 / OFFLINE).
    const mapping = extensionContext.globalState.get<Record<string, string>>('gitRootInstanceMap', {});
    const cached = validInstanceIdOrEmpty(mapping[gitRoot]);
    if (cached) {
      if (globalId && isValidInstanceId(globalId) && cached !== globalId) {
        // Global is authoritative and differs from the stale cache → drop the cache entry.
        delete mapping[gitRoot];
        void extensionContext.globalState.update('gitRootInstanceMap', mapping);
        log(`dropped stale cached instanceId ${cached} for ${gitRoot}; using global ${globalId}`);
        return remember(globalId);
      }
      return remember(cached);
    }
  }

  return remember(globalId);
}

// ── Silent Auto-Setup — runs on every activation when credentials are missing ─

/**
 * Silently provision an API key + Brain instance without any user interaction.
 *
 * Strategy:
 *  1. GitHub silent OAuth exchange (zero-click — reuses existing VS Code GitHub session)
 *  2. Instant-trial fallback (also zero-click — no account needed)
 *  3. Write credentials + auto-provision instance via /api/v1/instances/auto
 *  4. Show a single success toast
 *
 * Returns true if credentials were successfully provisioned, false if both methods
 * failed (e.g. fully offline). The caller shows the manual wizard in that case.
 */
async function silentAutoSetup(context: vscode.ExtensionContext): Promise<boolean> {
  const config = vscode.workspace.getConfiguration('cachly');
  const BASE_URL = apiBaseUrl(config);

  // Re-check inside the timeout — another activation path may have filled them already.
  // Use isValidApiKey so a malformed/partial key from a race doesn't count as "done".
  const existingKey = config.get<string>('apiKey', '');
  if (isValidApiKey(existingKey) && config.get<string>('instanceId', '')) return true;
  einrichtungBegonnen = true;

  let apiKey = '';
  let instanceId = '';
  let githubLogin = '';
  let isTrial = false;

  /**
   * A KEY THAT IS ALREADY THERE IS NEVER REPLACED (Fix 2026-08-17).
   *
   * This function also runs when the key is valid but `instanceId` is empty —
   * which happens whenever step 4 below could not reach
   * /api/v1/instances/auto once. It then started from an empty local `apiKey`,
   * fell through to instant-trial, and wrote a FRESH TRIAL KEY over the
   * existing one at step 3.
   *
   * For a paying user that is silent data loss: the new key points at a new,
   * empty Brain, and every lesson they ever saved sits on the old instance
   * they can no longer reach from the editor. Nothing on screen says so — the
   * status bar simply shows a Brain with zero lessons.
   *
   * A missing instance id is a reason to provision an instance, never a reason
   * to get a new identity.
   */
  if (isValidApiKey(existingKey)) {
    apiKey = existingKey.trim();
    instanceId = config.get<string>('instanceId', '');
  }

  // ── 1. GitHub silent exchange (zero-click) ───────────────────────────────
  const ghResult = apiKey ? null : await tryGitHubSilentAuth(BASE_URL);
  if (ghResult) {
    apiKey = ghResult.apiKey;
    instanceId = ghResult.instanceId ?? '';
    githubLogin = ghResult.githubLogin;
  }

  // ── 2. Instant-trial fallback (also zero-click) ──────────────────────────
  if (!apiKey) {
    try {
      /**
   * The API returns `trial_ends_at`, not `expires_at` (verified against
   * POST /auth/instant-trial on 2026-08-17: fields are api_key, instance_id,
   * message, trial, trial_ends_at). Reading the wrong name meant
   * `trialExpiresAt` was never stored — which made the whole trial-expiry
   * banner dead code. A trial user was never warned; their Brain simply
   * stopped answering one day. Both names are accepted so an older API
   * shape keeps working.
   */
  type TrialResp = { api_key: string; instance_id: string; trial: boolean; trial_ends_at?: string; expires_at?: string };
      const trialResp = await apiPostAnon(`${BASE_URL}/auth/instant-trial`, {}) as TrialResp | null;
      if (trialResp?.api_key) {
        apiKey = trialResp.api_key;
        instanceId = trialResp.instance_id ?? '';
        isTrial = true;
        await config.update('trialExpiresAt', (trialResp.trial_ends_at ?? trialResp.expires_at), vscode.ConfigurationTarget.Global);
      }
    } catch { /* offline — caller will show onboarding wizard */ }
  }

  if (!apiKey) return false; // Both methods failed

  // ── 3. Write API key ─────────────────────────────────────────────────────
  await config.update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
  // 0.12.22: Das Ereignis heisst "Konto angelegt" und kommt genau dann, wenn die API
  // eines angelegt hat, nicht erst nach dem Schreiben der Dateien.
  if (isTrial) trackVSCodeEvent('vscode_trial_started', { apiKey, instanceId, once: true });

  // ── 4. Auto-provision Brain instance (if not returned by auth step) ──────
  if (!instanceId) {
    try {
      instanceId = (await findeOderLegeInstanzAn(BASE_URL, apiKey))?.id ?? '';
    } catch { /* non-fatal — instance will be provisioned on next call */ }
  }

  if (instanceId) {
    await config.update('instanceId', instanceId, vscode.ConfigurationTarget.Global);
  }

  // ── 5. Write workspace files (.mcp.json, copilot-instructions.md, settings) ──
  let copilot: CopilotAnbindung | undefined;
  if (instanceId) {
    try { copilot = await writeWorkspaceFiles(BASE_URL, apiKey, instanceId); } catch { /* non-fatal */ }
    meldeAnbindung(copilot, apiKey, instanceId);
  }

  // ── 6. Track + notify ─────────────────────────────────────────────────────
  // 03.11.2026 (vscode-7): Ohne Brain-Kennung ist nichts angebunden. Dann keine
  // Erfolgsmeldung und onboardingShown bleibt offen; stattdessen ein ehrlicher Hinweis.
  if (!instanceId) {
    log('auto setup: key stored, but no Brain instance could be created');
    void vscode.window.showWarningMessage(
      '🧠 Cachly: your key is saved, but the Brain could not be created yet. Nothing is connected to this project.',
      'Retry',
    ).then(a => { if (a === 'Retry') void setupAICommand(); });
    startRefreshLoop();
    return true;
  }
  if (githubLogin) trackVSCodeEvent('vscode_github_linked', { apiKey, instanceId, once: true });
  const gemeldet = githubLogin || isTrial ? zeigePanelHinweis(einrichtungsText(isTrial, copilot, githubLogin)) : undefined;

  // 04.12.2026 (vscode-funnel): silentAutoSetup ist der Hauptweg und schliesst
  // die Einrichtung hier vollstaendig ab (Schluessel, Instanz, Dateien). Nur
  // finishSetup (der manuelle Assistent) feuerte bisher vscode_setup_completed;
  // der stille Weg blieb unsichtbar, daher "abgeschlossen 0" im Trichter.
  // once:true verhindert Doppelzaehlung, falls spaeter noch finishSetup laeuft.
  trackVSCodeEvent('vscode_setup_completed', { apiKey, instanceId, once: true });
  void ersterAufrufMelden(BASE_URL, apiKey, instanceId);

  // Mark onboarding done so the fallback wizard doesn't appear redundantly
  void context.globalState.update('onboardingShown', true);

  // Restart refresh loop, flush offline lessons + framework detection
  startRefreshLoop();
  void flushOfflineQueue();
  // Beide Meldungen teilen sich ein Budget, und die zur Einrichtung ist die wichtigere.
  if (await gemeldet === false) vscode.window.setStatusBarMessage('$(brain) cachly: Brain connected', QUITTUNG_MS);
  detectAndSuggestFrameworks(context);

  return true;
}

/** Die Meldung nach einer gelungenen Einrichtung, still oder auf Klick. Sie traegt den Hinweis auf das Panel. */
function einrichtungsText(testBrain: boolean, copilot: CopilotAnbindung | undefined, githubLogin = ''): string {
  return testBrain
    ? `🧠 Test Brain ready on EU servers! ${anbindungsSatz(copilot)} Link your account anytime for dashboard & cross-machine sync.`
    : `🧠 Brain connected${githubLogin ? ` via GitHub @${githubLogin}` : ''}! Your AI now has persistent memory. ${anbindungsSatz(copilot)}`;
}

/**
 * Erster echter Brain-Aufruf, hoechstens einmal je Installation (lib/ersterAufruf.ts).
 * Von finishSetup, silentAutoSetup UND dem Start schon eingerichteter Installationen
 * gerufen; vorher deckte nur finishSetup den Schritt ab, der Hauptweg blieb bei 0.
 */
async function ersterAufrufMelden(baseUrl: string, apiKey: string, instanceId: string): Promise<void> {
  // Der Aufruf dient nur der Meldung. Ohne Zustimmung entfaellt er, und der Merker bleibt frei.
  if (!telemetrieAn()) return;
  const ctx = extensionContext;
  await meldeErstenAufrufEinmal({
    hole: apiGet,
    merkerGesetzt: () => ctx?.globalState.get<boolean>(ERSTER_AUFRUF_MERKER, false) === true,
    setzeMerker: async () => { await ctx?.globalState.update(ERSTER_AUFRUF_MERKER, true); },
    melde: () => trackVSCodeEvent('first_call_success', { apiKey, instanceId, once: true, reason: 'vscode-health' }),
  }, baseUrl, apiKey, instanceId).catch(() => undefined);
}

// ── Setup AI command — zero-friction Device Code Flow ────────────────────────

/**
 * Attempt a truly zero-click setup via VS Code's built-in GitHub authentication.
 *
 * Returns the linked Cachly api_key + instance_id if successful, or null if the
 * user isn't signed into GitHub, declined the prompt, or our backend rejected
 * the token. In all "null" cases the caller falls through to instant-trial /
 * device flow so onboarding is never blocked.
 *
 * `silent: true` means VS Code reuses an existing GitHub session WITHOUT a
 * permission dialog if one exists — most developers using Copilot or Pull
 * Request reviews already have this. Only the `read:user` scope is requested
 * (the minimum needed to call `GET /user`); we do not touch any repo data.
 */
async function tryGitHubSilentAuth(
  baseUrl: string,
): Promise<{ apiKey: string; instanceId?: string; githubLogin: string } | null> {
  try {
    const session = await vscode.authentication.getSession(
      'github',
      ['read:user'],
      { silent: true },
    );
    if (!session?.accessToken) return null;

    type GhExchangeResp = {
      api_key?: string;
      instance_id?: string;
      github_login?: string;
      trial?: boolean;
      error?: string;
    };
    const resp = (await apiPostAnon(`${baseUrl}/auth/github-vscode`, {
      github_token: session.accessToken,
    })) as GhExchangeResp | null;

    if (!resp?.api_key) return null;
    return {
      apiKey: resp.api_key,
      instanceId: resp.instance_id,
      githubLogin: resp.github_login ?? session.account?.label ?? 'user',
    };
  } catch {
    // No GitHub session available, network glitch, etc. — caller falls back.
    return null;
  }
}

/** Warum die Anmeldung im Browser endete, je Grund aus device_flow_failed. */
const ANMELDUNG_ENDE: Record<string, string> = {
  cancelled: '🧠 Cachly: sign-in cancelled. Nothing was changed.',
  access_denied: '🧠 Cachly: the sign-in was denied in the browser. Nothing was changed.',
  expired_token: '🧠 Cachly: the sign-in code expired before it was confirmed. Try again to get a new one.',
  timeout: '🧠 Cachly: the sign-in code expired before it was confirmed. Try again to get a new one.',
};

export async function setupAICommand(optionen?: { neuAnmelden?: boolean }) {
  if (adresseUnbrauchbar()) return;
  const config = vscode.workspace.getConfiguration('cachly');
  const BASE_URL = apiBaseUrl(config);

  // If already wired up, confirm before re-configuring
  const existingKey = config.get<string>('apiKey', '');
  const existingInstance = await getEffectiveInstanceId();
  // 03.11.2026 (vscode-3): Nach "Reconnect" lief bisher alles mit dem alten Schluessel
  // weiter, weil jeder Anmeldeschritt an `!apiKey` hing. Jetzt beginnt der Ablauf leer,
  // ueberspringt die stillen Wege (GitHub, Test-Brain) und geht in die Browser-Anmeldung.
  // Der alte Schluessel bleibt in den Einstellungen, bis ein neuer ankommt.
  // Aus der Hilfe zu einem abgelehnten Schluessel: der Mensch hat schon "Reconnect"
  // geklickt, also keine zweite Frage.
  let reconnect = optionen?.neuAnmelden === true;
  if (!reconnect && existingKey && existingInstance) {
    const action = await vscode.window.showInformationMessage(
      '🧠 Cachly Brain is already connected to this workspace. Reconnect with a different account?',
      'Reconnect', 'Cancel',
    );
    if (action !== 'Reconnect') return;
    reconnect = true;
  }

  // 04.12.2026 (vscode-funnel): Erst zaehlen, wenn der Nutzer die Einrichtung
  // wirklich beginnt. Vorher stand dieser Aufruf vor dem Reconnect-Dialog, so
  // zaehlte jeder "Cancel" bei schon verbundenem Brain als abgebrochener Start
  // — der Trichter zeigte Starts ohne moegliches Ende.
  trackVSCodeEvent('vscode_setup_started', { once: true });
  einrichtungBegonnen = true;

  let token = '';

  // ── Step 0a: GitHub silent auth (TRULY zero-click) ────────────────────────
  // If the user is already signed into GitHub in VS Code (true for ~95% of devs),
  // we obtain an OAuth token silently — no browser popup, no permission dialog —
  // and exchange it for a *real* (non-trial) cachly key + Brain instance.
  // This gives them a permanent account from minute 1, no "Link Account" needed.
  let apiKey = reconnect ? '' : config.get<string>('apiKey', '');
  if (!apiKey && !reconnect) {
    const ghKey = await tryGitHubSilentAuth(BASE_URL);
    if (ghKey) {
      apiKey = ghKey.apiKey;
      await config.update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
      if (ghKey.instanceId) {
        await config.update('instanceId', ghKey.instanceId, vscode.ConfigurationTarget.Global);
      }
      trackVSCodeEvent('vscode_github_linked', { apiKey, instanceId: ghKey.instanceId ?? '', once: true });

      token = apiKey;
      await finishSetup(token, BASE_URL, { githubLogin: ghKey.githubLogin });
      return;
    }
  }

  // ── Step 0b: Instant Trial (zero-friction fallback, no account needed) ────
  // Try to get a 14-day trial key immediately, no sign-up required.
  // If the user already has a key (trial or real), skip this step.
  /**
   * The API returns `trial_ends_at`, not `expires_at` (verified against
   * POST /auth/instant-trial on 2026-08-17: fields are api_key, instance_id,
   * message, trial, trial_ends_at). Reading the wrong name meant
   * `trialExpiresAt` was never stored — which made the whole trial-expiry
   * banner dead code. A trial user was never warned; their Brain simply
   * stopped answering one day. Both names are accepted so an older API
   * shape keeps working.
   */
  type TrialResp = { api_key: string; instance_id: string; trial: boolean; trial_ends_at?: string; expires_at?: string };
  if (!apiKey && !reconnect) {
    let trialResp: TrialResp | null = null;
    try {
      trialResp = await apiPostAnon(`${BASE_URL}/auth/instant-trial`, {}) as TrialResp | null;
    } catch { /* fallback to device flow */ }

    if (trialResp?.api_key) {
      apiKey = trialResp.api_key;
      await config.update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
      // Store trial expiry so the status bar can show a countdown
      await config.update('trialExpiresAt', (trialResp.trial_ends_at ?? trialResp.expires_at), vscode.ConfigurationTarget.Global);

      // If the API already provisioned an instance, store it directly
      if (trialResp.instance_id) {
        await config.update('instanceId', trialResp.instance_id, vscode.ConfigurationTarget.Global);
      }

      trackVSCodeEvent('vscode_trial_started', { apiKey, instanceId: trialResp.instance_id ?? '', once: true });

      token = apiKey;
      await finishSetup(token, BASE_URL);
      return;
    }
  }

  // ── Step 1: Device Authorization Flow (RFC 8628) — for returning users ────
  // Reaches here if: instant trial failed OR user already has a key and clicked Reconnect.
  if (!apiKey) {
    // 1a. Request a device code from the API.
    type DeviceResp = { device_code: string; user_code: string; verification_uri: string; expires_in?: number; interval?: number };
    let deviceResp: DeviceResp | null = null;
    try {
      deviceResp = await apiPostAnon(`${BASE_URL}/auth/device`, {}) as DeviceResp | null;
    } catch {
      // Fallback: let user paste key manually if device flow endpoint is unreachable.
    }

    if (deviceResp?.device_code) {
      // Lehnt die API den Sofort-Test ab (403 sign_in_required), ist die Anmeldung im
      // Browser ohne GitHub-Sitzung der einzige Weg. Bis 23.12.2026 meldete sie weder
      // Beginn noch Ende; wer hier aufgab, war unsichtbar.
      // Gleiche Namen wie der MCP-Server, ohne `once`: ein zweiter Versuch zaehlt.
      trackVSCodeEvent('device_flow_started');
      // 1b. Open browser to approval page with the code pre-filled.
      const approvalUrl = `${deviceResp.verification_uri}?code=${deviceResp.user_code}`;
      void vscode.env.openExternal(vscode.Uri.parse(approvalUrl));

      // 1c. Poll in background while showing progress notification.
      let grund = 'timeout';
      const obtained = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `🧠 Cachly Brain Setup — enter code  ${deviceResp.user_code}  at cachly.dev/device`,
          cancellable: true,
        },
        async (_progress, cancelToken) => {
          const { device_code } = deviceResp!;
          // Frist und Abstand kommen vom Server (siehe lib/geraeteFrist.ts).
          const { abstandMs, versuche } = geraeteFrist(deviceResp!.expires_in, deviceResp!.interval);
          for (let i = 0; i < versuche; i++) {
            if (cancelToken.isCancellationRequested) { grund = 'cancelled'; return null; }
            await new Promise<void>((r) => setTimeout(r, abstandMs));
            try {
              const poll = await apiPostAnon(`${BASE_URL}/auth/device/token`, { device_code }) as
                { access_token?: string; error?: string } | null;
              if (poll?.access_token) return poll.access_token;
              if (poll?.error === 'expired_token' || poll?.error === 'access_denied') { grund = poll.error; return null; }
              // 'authorization_pending' → keep polling
            } catch { /* network glitch – keep polling */ }
          }
          return null; // Frist des Servers abgelaufen
        },
      );

      if (!obtained) {
        trackVSCodeEvent('device_flow_failed', { reason: grund });
        // Eigener Satz je Grund und ein Knopf: "cancelled or timed out" liess offen, was
        // geschah, und fuehrte nirgends weiter.
        void vscode.window.showWarningMessage(ANMELDUNG_ENDE[grund] ?? ANMELDUNG_ENDE.timeout, 'Try again').then((a) => {
          if (a === 'Try again') void setupAICommand(reconnect ? { neuAnmelden: true } : undefined);
        });
        return;
      }
      apiKey = obtained;
      trackVSCodeEvent('device_flow_completed', { apiKey });
      await config.update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
    } else {
      trackVSCodeEvent('device_flow_failed', { reason: 'device_flow_unavailable' });
      // vscode-3: Wer das Konto wechseln will, bekommt kein neues Test-Brain untergeschoben.
      if (reconnect) {
        void vscode.window.showWarningMessage(
          '🧠 Cachly: could not start the sign-in. Your current key is unchanged. Please try again later.',
        );
        return;
      }
      // Device flow unavailable — retry instant-trial once more (covers transient API restart),
      // then open dashboard as last resort. No paste-box: users should never need to copy keys.
      await new Promise<void>((r) => setTimeout(r, 2000));
      let retryResp: TrialResp | null = null;
      try {
        retryResp = await apiPostAnon(`${BASE_URL}/auth/instant-trial`, {}) as TrialResp | null;
      } catch { /* ignore */ }

      if (retryResp?.api_key) {
        apiKey = retryResp.api_key;
        await config.update('apiKey', apiKey, vscode.ConfigurationTarget.Global);
        if ((retryResp.trial_ends_at ?? retryResp.expires_at)) await config.update('trialExpiresAt', (retryResp.trial_ends_at ?? retryResp.expires_at), vscode.ConfigurationTarget.Global);
        if (retryResp.instance_id) await config.update('instanceId', retryResp.instance_id, vscode.ConfigurationTarget.Global);
        token = apiKey;
        await finishSetup(token, BASE_URL);
        return;
      }

      // Both instant-trial and device flow unavailable → open setup page.
      void vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev/setup-ai'));
      void vscode.window.showWarningMessage(
        '🧠 Cachly Brain: Auto-setup temporarily unavailable. Copy your API key from cachly.dev/setup-ai and paste it in Settings → cachly.apiKey.',
        'Open Setup Page',
      ).then((a) => { if (a === 'Open Setup Page') void vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev/setup-ai')); });
      return;
    }
  }
  token = apiKey;

  await finishSetup(token, BASE_URL, { reconnect });
}

// ── Link Account — moves the test Brain into the signed-in account ───────────
//
// Bis zum 11.10.2026 meldete dieser Befehl neu an und legte ein NEUES Brain an;
// die Lektionen blieben im Test-Brain. Jetzt zieht er das Test-Brain um
// (lib/uebernahme.ts, POST /auth/trial/claim): Anmeldung im Browser bei
// Keycloak, dann EIN Aufruf mit Anmeldung UND Test-Schluessel. Der Server
// widerruft jeden Test-Schluessel und gibt einen neuen zurueck, der hier und
// in den Projekt-Configs den alten ersetzt.
/**
 * Nimmt cachly.apiKey aus den Ordner-Einstellungen (Arbeitsbereich und Ordner) heraus.
 * Die Benutzer-Einstellung bleibt unberuehrt. Gibt false zurueck, wenn die Ebene nicht
 * zu leeren war (z. B. kein Ordner offen).
 */
async function entferneOrdnerSchluessel(): Promise<boolean> {
  const ordner = vscode.workspace.workspaceFolders?.[0]?.uri;
  const bereich = vscode.workspace.getConfiguration('cachly', ordner);
  try {
    await bereich.update('apiKey', undefined, vscode.ConfigurationTarget.Workspace);
    if (ordner) await bereich.update('apiKey', undefined, vscode.ConfigurationTarget.WorkspaceFolder);
    return true;
  } catch {
    return false;
  }
}

async function linkAccountCommand() {
  const config = vscode.workspace.getConfiguration('cachly');
  // Adresse und Schluessel nur aus den Benutzer-Einstellungen — ein fremder
  // Ordner kann beide in .vscode/settings.json setzen (lib/uebernahme.ts).
  const adresse = pruefeApiAdresse(config.inspect<string>('apiUrl'));
  if (adresse.art === 'arbeitsbereich') {
    void vscode.window.showWarningMessage(
      'Cachly: this folder sets its own cachly.apiUrl in .vscode/settings.json. For your safety, Link Account '
      + 'only sends your sign-in to the address in your user settings. Remove cachly.apiUrl from the folder settings and try again.',
    );
    return;
  }
  if (adresseUnbrauchbar() || adresse.art === 'unbrauchbar') return;
  const BASE_URL = adresse.url;

  const quelle = pruefeSchluesselQuelle(config.inspect<string>('apiKey'));
  if (quelle.art === 'kein-schluessel') {
    void vscode.commands.executeCommand('cachly.setup');
    return;
  }
  if (quelle.art === 'konto') {
    void vscode.window.showInformationMessage('🧠 Cachly: this Brain already belongs to your account. There is nothing to link.');
    return;
  }
  if (quelle.art === 'arbeitsbereich') {
    // Kein harter Abbruch mehr: der Nutzer entscheidet per Knopf, ob der Ordner-Schluessel
    // weg soll. Danach gilt der Schluessel aus den Benutzer-Einstellungen, und die
    // Pruefung oben laeuft ein zweites Mal. Die Sicherheitsregel bleibt: Ohne Klick
    // passiert nichts, und ein fremder Ordner-Schluessel wird nie uebernommen.
    const wahl = await vscode.window.showWarningMessage(
      'Cachly: this folder sets its own cachly.apiKey in .vscode/settings.json. Link Account only moves a test Brain '
      + 'whose key is in your user settings. Remove the key from this folder\'s settings? This folder then uses your user key.',
      { modal: true },
      'Remove folder key',
    );
    if (wahl !== 'Remove folder key') return;
    const entfernt = await entferneOrdnerSchluessel();
    if (!entfernt) {
      void vscode.window.showWarningMessage('Cachly: could not change the folder settings. Nothing was changed. Remove cachly.apiKey from .vscode/settings.json by hand.');
      return;
    }
    const nochmal = pruefeSchluesselQuelle(vscode.workspace.getConfiguration('cachly').inspect<string>('apiKey'));
    if (nochmal.art === 'arbeitsbereich') return; // nie zwei Mal fragen: die Ebene war nicht zu leeren
    return linkAccountCommand();
  }
  const testSchluessel = quelle.schluessel;

  // 1. Anmeldung bei Keycloak im Browser.
  let anmeldeToken: string | null = null;
  try {
    const code = await starteKeycloakAnmeldung(httpPost);
    void vscode.env.openExternal(vscode.Uri.parse(code.adresse));
    anmeldeToken = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: `🧠 Cachly: sign in in your browser and confirm code ${code.userCode} to move your test Brain into your account`,
        cancellable: true,
      },
      (_progress, cancelToken) => warteAufKeycloakAnmeldung(httpPost, code, {
        abgebrochen: () => cancelToken.isCancellationRequested,
      }),
    );
  } catch (e) {
    void vscode.window.showWarningMessage(`Cachly: ${fehlerText(e)}`);
    return;
  }
  if (!anmeldeToken) {
    void vscode.window.showWarningMessage('Cachly: sign-in cancelled. Nothing was changed.');
    return;
  }

  // 2. Uebernahme: Anmeldung und Test-Schluessel im selben Aufruf.
  let erg;
  try {
    const token = anmeldeToken;
    erg = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: '🧠 Cachly: moving your test Brain into your account — it restarts once, up to a minute…',
      },
      () => uebernimm(httpPost, BASE_URL, token, testSchluessel, userAgent()),
    );
  } catch (e) {
    void vscode.window.showWarningMessage(`Cachly: ${fehlerText(e)}`);
    return;
  }

  // 3. Der neue Schluessel ersetzt den widerrufenen — hier und in den Projekt-Configs.
  await config.update('apiKey', erg.apiKey, vscode.ConfigurationTarget.Global);
  await config.update('trialExpiresAt', undefined, vscode.ConfigurationTarget.Global);
  if (config.inspect<string>('instanceId')?.globalValue) {
    await config.update('instanceId', erg.instanceId, vscode.ConfigurationTarget.Global);
  }
  let copilot: CopilotAnbindung | undefined;
  try { copilot = await writeWorkspaceFiles(BASE_URL, erg.apiKey, erg.instanceId); } catch { /* non-fatal */ }
  trackVSCodeEvent('vscode_account_linked', { apiKey: erg.apiKey, instanceId: erg.instanceId, once: true });

  // 4. Erst nachsehen, dann "Lessons kept" sagen.
  const bestaetigt = await brainImKonto(httpGet, BASE_URL, erg.apiKey, erg.instanceId);
  void vscode.window.showInformationMessage(`🧠 Cachly: ${erfolgsText(erg, bestaetigt)} ${anbindungsSatz(copilot)}`);
  startRefreshLoop();
  void updateStatusBar();
}

// Clears all stored auth state (apiKey + instanceId) so the next setup starts fresh.
// Surfaced as command 'cachly.resetAuth' AND auto-invoked when the API rejects our token.
async function resetAuthCommand() {
  const config = vscode.workspace.getConfiguration('cachly');
  await config.update('apiKey', undefined, vscode.ConfigurationTarget.Global);
  await config.update('instanceId', undefined, vscode.ConfigurationTarget.Global);
  await config.update('trialExpiresAt', undefined, vscode.ConfigurationTarget.Global);
  void vscode.window.showInformationMessage(
    '🧠 cachly: signed out. Run "Cachly: Connect Brain" to reconnect.',
    'Connect now',
  ).then(a => { if (a === 'Connect now') void vscode.commands.executeCommand('cachly.setup'); });
}

async function showAuthErrorAndOfferReset(reason: string) {
  const choice = await vscode.window.showWarningMessage(
    `🧠 cachly: ${reason} Sign out and reconnect to fix it.`,
    'Sign out & reconnect',
    'Sign out',
    'Cancel',
  );
  if (choice === 'Sign out & reconnect') {
    await resetAuthCommand();
    void vscode.commands.executeCommand('cachly.setup');
  } else if (choice === 'Sign out') {
    await resetAuthCommand();
  }
}

type AutoAntwort = {
  instance_id?: string;
  status?: string;
  created?: boolean;
  instance?: { id: string; status: string; name: string };
};

/**
 * POST /api/v1/instances/auto: gibt das vorhandene Brain des Kontos zurueck oder legt ein
 * leeres Free-Brain an. Der eine Weg fuer finishSetup, silentAutoSetup und den Ersatz nach
 * einem geloeschten Sofort-Test-Brain. Wirft HttpError bei Fehlern.
 */
async function legeInstanzAn(baseUrl: string, token: string): Promise<{ id: string; laeuft: boolean } | undefined> {
  const autoData = await apiPost(`${baseUrl}/api/v1/instances/auto`, token, {}) as AutoAntwort | null;
  // Vorhandene Instanz: Kennung direkt nehmen. Neu angelegt: Kennung kommt aus der Anlage.
  if (autoData?.instance?.id) return { id: autoData.instance.id, laeuft: autoData.instance.status === 'running' };
  if (autoData?.instance_id) return { id: autoData.instance_id, laeuft: false };
  return undefined;
}

// ── Gespeichertes Brain geloescht (404, Schluessel gilt) ─────────────────────
// Siehe lib/brainWeg.ts. Hoechstens ein Anlegeversuch je Fenster-Sitzung; ein
// registrierter Schluessel legt NIE selbst ein Brain an.
let ersatzBrainVersucht = false;
let ersatzBrainLaeuft = false;
const brainWegGemeldet = new Set<string>();

async function behandleBrainWeg(
  baseUrl: string, apiKey: string, alteId: string, vorspann = '', grund?: string,
): Promise<'ersetzt' | 'gemeldet'> {
  const oeffneDashboard = () => { void vscode.env.openExternal(vscode.Uri.parse(DASHBOARD_URL)); };
  if (!istSofortTestSchluessel(apiKey)) {
    // Registrierter Schluessel: nie automatisch anlegen. Aus dem Hintergrund einmal je Brain und
    // Sitzung melden; wer gerade selbst eine Lektion speichert, bekommt die Antwort jedes Mal.
    if (!vorspann && brainWegGemeldet.has(alteId)) return 'gemeldet';
    brainWegGemeldet.add(alteId);
    void vscode.window.showWarningMessage(
      `🧠 ${vorspann}${brainWegText(alteId)}`, 'Open dashboard', 'Connect Brain',
    ).then((c) => {
      if (c === 'Open dashboard') oeffneDashboard();
      else if (c === 'Connect Brain') void setupAICommand();
    });
    return 'gemeldet';
  }

  if (ersatzBrainVersucht) {
    // Der eine Versuch dieser Sitzung ist durch. Wer selbst speichert, erfaehrt, wo seine Lektion liegt.
    if (vorspann && !ersatzBrainLaeuft) {
      void vscode.window.showWarningMessage(
        `🧠 ${vorspann}Your trial Brain no longer exists and no new one could be created yet. Connect a Brain to save it.`,
        'Connect Brain',
      ).then((c) => { if (c === 'Connect Brain') void setupAICommand(); });
    }
    return 'gemeldet';
  }
  ersatzBrainVersucht = true;
  ersatzBrainLaeuft = true;
  try {
    // Der Grund steht nur in der 404-Antwort von GET /instances/:id; /learn nennt ihn nicht.
    if (grund === undefined) {
      try { await apiGet(`${baseUrl}/api/v1/instances/${alteId}`, apiKey); } catch (e) { grund = grundAusFehler(e); }
    }
    const neu = await legeInstanzAn(baseUrl, apiKey);
    if (!neu) throw new HttpError(0, null);
    log('trial Brain was removed; new Brain created', alteId, '->', neu.id);
    await ersetzeGespeicherteInstanz(baseUrl, apiKey, alteId, neu.id);
    void vscode.window.showInformationMessage(ersatzAngelegtText(alteId, grund));
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 0;
    log('trial Brain was removed; new Brain could not be created', status);
    void vscode.window.showWarningMessage(
      ersatzFehlerText(status, e instanceof HttpError ? e.body : null), 'Connect Brain', 'Open dashboard',
    ).then((c) => {
      if (c === 'Connect Brain') void setupAICommand();
      else if (c === 'Open dashboard') oeffneDashboard();
    });
    return 'gemeldet';
  } finally {
    ersatzBrainLaeuft = false;
  }
  // Die gesammelten Lektionen gehen jetzt ins neue Brain (Warteschlange wie immer).
  void flushOfflineQueue();
  return 'ersetzt';
}

/** Neue Instanz dort eintragen, wo die alte stand. credentials.json nur, wenn dort genau die alte stand. */
async function ersetzeGespeicherteInstanz(baseUrl: string, apiKey: string, alteId: string, neueId: string): Promise<void> {
  ersetzteKennungen.set(alteId, neueId);
  const config = vscode.workspace.getConfiguration('cachly');
  const stufen = config.inspect<string>('instanceId');
  let gesetzt = false;
  const tausche = async (wert: string | undefined, ziel: vscode.ConfigurationTarget) => {
    if (wert !== alteId) return;
    await config.update('instanceId', neueId, ziel);
    gesetzt = true;
  };
  await tausche(stufen?.globalValue, vscode.ConfigurationTarget.Global);
  await tausche(stufen?.workspaceValue, vscode.ConfigurationTarget.Workspace);
  await tausche(stufen?.workspaceFolderValue, vscode.ConfigurationTarget.WorkspaceFolder);
  // Stand die alte Kennung in keiner Einstellung (nur in .vscode/settings.json), schreibt writeWorkspaceFiles sie um.
  // Ohne Angaben der Stufen (Testumgebung) und ohne Treffer: global setzen.
  if (!gesetzt && !stufen) await config.update('instanceId', neueId, vscode.ConfigurationTarget.Global);

  // Mehrere Ordner im Arbeitsbereich: JEDER Ordner, dessen Einstellung oder Projektdatei genau die alte
  // Kennung traegt, wird umgestellt, nicht nur der aktive. Ordner mit anderer Kennung bleiben unberuehrt.
  const ordner = vscode.workspace.workspaceFolders ?? [];
  for (const o of ordner) {
    const ordnerConfig = vscode.workspace.getConfiguration('cachly', o.uri);
    if (ordnerConfig.inspect<string>('instanceId')?.workspaceFolderValue === alteId) {
      try { await ordnerConfig.update('instanceId', neueId, vscode.ConfigurationTarget.WorkspaceFolder); } catch (e) {
        log('folder setting not switched', o.uri.fsPath, (e as Error).message);
      }
    }
  }
  if (vscode.workspace.isTrusted) {
    await ersetzeKennungInOrdnern(ordner.map((o) => o.uri.fsPath), alteId, neueId);
  }

  await ersetzeHeimInstanz({ apiKey, alteId, neueId });
  // Wie bei der Einrichtung: Projektdateien (.mcp.json, .vscode/settings.json, ...) und Startwissen.
  try { await writeWorkspaceFiles(baseUrl, apiKey, neueId); } catch (e) { log('workspace files not rewritten', (e as Error).message); }
  void updateStatusBar();
}

/**
 * Ein an ein Brain gebundener Schluessel darf keine Brains anlegen oder auflisten
 * (403 instance_mismatch). Er ist trotzdem in Ordnung: sein Brain steht neben ihm
 * in ~/.cachly/credentials.json.
 */
async function findeOderLegeInstanzAn(baseUrl: string, apiKey: string): Promise<{ id: string; laeuft: boolean } | undefined> {
  try {
    return await legeInstanzAn(baseUrl, apiKey);
  } catch (e) {
    if (hilfeZuFehler(e) !== 'instance_mismatch') throw e;
    const id = await liesHeimKennung(apiKey);
    if (!id || !isValidInstanceId(id)) throw e;
    return { id, laeuft: false };
  }
}

// ── Abgelehnter Schluessel: ein Satz, ein Knopf ──────────────────────────────

const gemeldeteAbweisungen = new Set<string>();

/** Von selbst hoechstens einmal je Grund, Schluessel und Brain; im Ruhemodus nur die Statuszeile. */
async function meldeAbweisung(grund: SchluesselGrund): Promise<void> {
  const config = vscode.workspace.getConfiguration('cachly');
  if (config.get<boolean>('quietMode', false)) return;
  const merkmal = `${grund}:${schluesselFingerabdruck(config.get<string>('apiKey', ''))}:${await getEffectiveInstanceId()}`;
  if (gemeldeteAbweisungen.has(merkmal)) return;
  gemeldeteAbweisungen.add(merkmal);
  await zeigeAbweisung(grund);
}

async function zeigeAbweisung(grund: SchluesselGrund): Promise<void> {
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const aktuelle = await getEffectiveInstanceId();
  const imHeim = grund === 'instance_mismatch' ? await liesHeimKennung(apiKey) : undefined;
  const richtige = imHeim && imHeim !== aktuelle && isValidInstanceId(imHeim) ? imHeim : undefined;
  const hilfe = hilfeZu(grund, Boolean(richtige));
  const wahl = await vscode.window.showWarningMessage(
    `🧠 cachly: ${hilfe.satz}${richtige ? ' Fix Brain ID switches this workspace to the Brain of your key.' : ''}`,
    ...(hilfe.aktion === 'kennung' ? [hilfe.knopf, 'Open settings'] : [hilfe.knopf]),
  );
  if (wahl === 'Open settings') {
    await vscode.commands.executeCommand('workbench.action.openSettings', 'cachly.instanceId');
  } else if (wahl === hilfe.knopf) {
    if (richtige) await ersetzeGespeicherteInstanz(apiBaseUrl(config), apiKey, aktuelle, richtige);
    else await setupAICommand({ neuAnmelden: true });
  }
}

/** Knopf in Statuszeile und Panel: die Hilfe zum aktuellen Grund noch einmal zeigen. */
async function behebeVerbindung(): Promise<void> {
  if (adresseUnbrauchbar()) return;
  const health = await fetchBrainHealth();
  if (health.abweisung) await zeigeAbweisung(health.abweisung);
  else await updateStatusBar();
}

async function finishSetup(token: string, baseUrl: string, { reconnect = false, githubLogin = '' } = {}) {
  const config = vscode.workspace.getConfiguration('cachly');

  // Exchange short-lived Keycloak JWT → long-lived cky_live_ API key
  if (token.startsWith('eyJ')) {
    try {
      const keyRes = await apiPost(`${baseUrl}/api/v1/api-keys`, token, {
        name: 'cachly-vscode', scope: 'read_write',
      }) as { key?: string } | null;
      if (keyRes?.key) token = keyRes.key;
    } catch (e) {
      if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
        await showAuthErrorAndOfferReset('Sign-in expired while exchanging your token.');
        return;
      }
      /* transient — fall back to JWT directly */
    }
  }
  await config.update('apiKey', token, vscode.ConfigurationTarget.Global);

  // Auto-provision a free Brain instance (idempotent — returns existing or creates one).
  // The response gives us the instance_id immediately — no need to search the list.
  // On Reconnect, ignore the previous account's instanceId so we never reuse a foreign ID.
  let instanceId = reconnect ? '' : config.get<string>('instanceId', '');
  let alreadyRunning = false;
  try {
    const auto = await findeOderLegeInstanzAn(baseUrl, token);
    if (auto) {
      instanceId = auto.id;
      alreadyRunning = auto.laeuft;
    }
  } catch (e) {
    if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
      await showAuthErrorAndOfferReset('Your stored API key was rejected by the server.');
      return;
    }
    /* non-fatal — will fall back to polling */
  }

  // If the existing instance is already running we can skip the poll entirely.
  let instanceStillProvisioning = false;
  let authFailed = false;
  if (!alreadyRunning) {
    // Poll up to 3 minutes (60 × 3s) for the instance to become running.
    // Free-tier cold-start on Hetzner can take 1-2 minutes.
    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: '🧠 cachly: starting Brain instance…',
      cancellable: true,
    }, async (progress, cancelToken) => {
      const maxAttempts = 60;
      for (let i = 0; i < maxAttempts; i++) {
        if (cancelToken.isCancellationRequested) {
          // User dismissed — configs will be written with the current instanceId;
          // MCP will connect automatically once the Brain finishes starting.
          instanceStillProvisioning = !!instanceId;
          void vscode.window.showInformationMessage(
            '🧠 cachly: Setup cancelled. Your Brain is still starting — MCP will connect automatically once it\'s ready.',
          );
          return;
        }
        await new Promise(r => setTimeout(r, 3000));
        const elapsed = Math.round((i + 1) * 3);
        const remaining = Math.max(0, maxAttempts * 3 - elapsed);
        progress.report({ message: `${elapsed}s elapsed — free tier takes up to 3 min on cold start (${remaining}s remaining)` });
        try {
          if (instanceId) {
            // Fast path: poll the single-instance endpoint directly
            const inst = await apiGet(`${baseUrl}/api/v1/instances/${instanceId}`, token) as
              { id?: string; status?: string } | null;
            if (inst?.status === 'running') { instanceStillProvisioning = false; return; }
          } else {
            // Fallback: scan the list for any active instance
            const data = await apiGet(`${baseUrl}/api/v1/instances`, token) as
              { data?: { id: string; status: string }[] } | null;
            const instances = data?.data ?? [];
            const running = instances.find(inst => inst.status === 'running');
            if (running) { instanceId = running.id; instanceStillProvisioning = false; return; }
            // Capture provisioning instance ID even if not yet running —
            // we still write the configs so the MCP server can connect once ready.
            if (!instanceId) {
              const provisioning = instances.find(inst =>
                inst.status === 'provisioning' || inst.status === 'starting' || inst.status === 'pending_payment'
              );
              if (provisioning) { instanceId = provisioning.id; }
            }
          }
        } catch (e) {
          // Auth failure: don't waste 3 minutes — bail immediately so the user can re-auth.
          if (e instanceof HttpError && (e.status === 401 || e.status === 403)) {
            authFailed = true;
            return;
          }
          /* transient error — retry next tick */
        }
      }
      // Timed out — if we have an ID, continue with configs (instance will be ready soon).
      instanceStillProvisioning = !!instanceId;
    });
  }

  if (authFailed) {
    await showAuthErrorAndOfferReset('Your stored API key was rejected by the server.');
    return;
  }

  if (!instanceId) {
    void vscode.window.showWarningMessage(
      '🧠 cachly: Could not reach your Brain. Check your connection and run "Cachly: Connect Brain" again.',
      'Retry',
    ).then(a => { if (a === 'Retry') void vscode.commands.executeCommand('cachly.setup'); });
    return;
  }

  if (instanceStillProvisioning) {
    // Write configs now so the MCP server is ready to connect as soon as the Brain starts.
    // Show a non-blocking toast — user can continue coding.
    void vscode.window.showInformationMessage(
      '🧠 cachly: Your Brain is still starting up (free tier cold-start ~2 min). MCP will connect automatically — keep coding!',
    );
  }

  // Write workspace configs (.mcp.json, .vscode/mcp.json, copilot-instructions.md, .vscode/settings.json)
  let copilot: CopilotAnbindung | undefined;
  try { copilot = await writeWorkspaceFiles(baseUrl, token, instanceId); } catch { /* non-fatal */ }
  meldeAnbindung(copilot, token, instanceId);

  // Persist globally so setup succeeds even when no folder is open, keeps Reconnect
  // consistent across windows, and avoids clobbering JSONC comments in .vscode/settings.json.
  await config.update('instanceId', instanceId, vscode.ConfigurationTarget.Global);
  lastResolvedInstanceId = instanceId;
  // Was vor der Anmeldung gespeichert wurde, geht jetzt hinaus, nicht erst im 5-Minuten-Takt.
  void flushOfflineQueue();

  trackVSCodeEvent('vscode_setup_completed', { instanceId, once: true });
  // Erster echter Brain-Aufruf gleich nach der Einrichtung (lib/ersterAufruf.ts): ohne ihn kam
  // first_call_success erst, wenn der KI-Agent ein Werkzeug rief. Nur bei laufender Instanz
  // und nur bei Erfolg gemeldet.
  if (!instanceStillProvisioning) void ersterAufrufMelden(baseUrl, token, instanceId);
  // Der Merker kommt erst jetzt: die Einrichtung ist wirklich abgeschlossen.
  if (extensionContext) void extensionContext.globalState.update('onboardingShown', true);

  if (!instanceStillProvisioning) await zeigePanelHinweis(einrichtungsText(istSofortTestSchluessel(token), copilot, githubLogin), { immer: true });
  updateStatusBar();
}

function buildCopilotInstructions(instanceId: string): string {
  // Wortgleich mit buildClaudeMdBlock (sdk/mcp/src/projektdateien.ts); ein Test haelt das fest.
  return `## Cachly AI Brain — Always Active

The Brain MCP server runs automatically. Instance: \`${instanceId}\`

---

### AT THE START of every new conversation (mandatory — first thing, before anything else):
If your context already holds a cachly briefing (a \`<cachly-memory>\` block injected at session start, as the cachly hooks in Claude Code do), read it and start on the task. It already lists the matching lessons, and more are injected with every prompt. Do not call session_start or smart_recall for the same thing again. Only if none of the injected lessons fits the task, call smart_recall once.
Otherwise call both in ONE message, side by side (parallel tool calls, not one after the other):
\`\`\`
session_start(instance_id="${instanceId}", workspace_path="<absolute path to this project>", focus="<first topic the user mentioned>")
smart_recall(instance_id="${instanceId}", query="<what you are about to do>")
\`\`\`
Tool results are usually collapsed for the user, so show them in one line what cachly found: copy the 🧠 line at the top of the result.
If a lesson fits the task, name it in one sentence ("Your brain knows this pattern — [lesson].") and use it. Do not repeat the whole briefing.
If the brain is empty or has 0 lessons, seed it once:
\`\`\`
brain_from_git(instance_id="${instanceId}", repo_path="<workspace_path>", limit=100)
\`\`\`

### BEFORE every task (mandatory):
Where lessons are injected with each prompt, read them. Otherwise, for each later task in the same conversation, call smart_recall again with that task as the query.

### AFTER every fix, deploy, or discovery, and AT THE END of every conversation (mandatory):
Store the lesson and close the session in ONE message, side by side (parallel tool calls):
\`\`\`
learn_from_attempts(instance_id="${instanceId}", topic="<category:keyword>", outcome="success"|"failure",
  what_worked="<decisive fact first: number, address, command>", what_failed="...", severity="critical"|"major"|"minor",
  file_paths=["..."], commands=["..."], tags=["..."])
session_end(instance_id="${instanceId}", summary="<one sentence: what was done>", files_changed=["..."])
\`\`\`
More fixes later in the same conversation: learn_from_attempts again; session_end only once, at the very end.

### WHEN the user corrects you or states a standing rule (mandatory, right away):
"always do X", "never Y again", "why did you do X again?": store it before you go on. session_start shows it at the top of every later session.
\`\`\`
learn_from_attempts(instance_id="${instanceId}", topic="rule:<keyword>", outcome="success",
  what_worked="<the rule in the user's words>", severity="critical", tags=["rule"])
\`\`\`

### WHEN debugging any error (mandatory before grepping/reading files):
\`\`\`
causal_trace(instance_id="${instanceId}", problem="<exact error or symptom>")
\`\`\`
If a known fix exists in the Brain, use it directly. Skip research if Brain has the answer.

### BEFORE any risky operation (deploy, migration, dependency upgrade):
\`\`\`
brain_predict(instance_id="${instanceId}", context="<what you are about to do>")
\`\`\`
Report predicted failure risks to the user before proceeding.

### Half-finished code rule:
Never commit code that does not compile. Run \`tsc --noEmit\` / \`go build ./...\` before every commit.
`;
}

async function writeFileContent(filePath: string, content: string): Promise<void> {
  await vscode.workspace.fs.writeFile(vscode.Uri.file(filePath), Buffer.from(content, 'utf8'));
}

/** Ersetzte Brain-Kennungen dieser Sitzung, alt -> neu. */
const ersetzteKennungen = new Map<string, string>();
let projektdateienLaufen: Promise<unknown> = Promise.resolve();

/**
 * Write .mcp.json, .github/copilot-instructions.md, and .vscode/settings.json
 * for the current workspace / git-root. Idempotent — safe to call multiple times.
 * Called from silentAutoSetup (background), finishSetup (manual wizard), and
 * checkMcpSetupAndNudge (catch-all safety net).
 *
 * Immer nur ein Durchlauf zugleich (24.12.2026): Beim Start schrieb einer noch die alte Kennung, waehrend das
 * geloeschte Brain ersetzt wurde. Wurde er zuletzt fertig, blieb das Projekt am geloeschten Brain haengen.
 */
export function writeWorkspaceFiles(baseUrl: string, apiKey: string, instanceId: string): Promise<CopilotAnbindung | undefined> {
  return nacheinander(() => schreibeProjektdateien(baseUrl, apiKey, ersetzteKennungen.get(instanceId) ?? instanceId));
}

/** Alles, was Projektdateien schreibt, laeuft hier hintereinander. Nie von innen darauf warten: Es haengt sich an. */
function nacheinander<T>(arbeit: () => Promise<T>): Promise<T> {
  const lauf = projektdateienLaufen.then(arbeit);
  projektdateienLaufen = lauf.catch(() => undefined);
  return lauf;
}

async function schreibeProjektdateien(baseUrl: string, apiKey: string, instanceId: string): Promise<CopilotAnbindung | undefined> {
  if (!INSTANZ_ID_MUSTER.test(instanceId)) {
    log('writeWorkspaceFiles: rejected invalid instanceId');
    return { weg: 'kein-ordner' };
  }
  const server = leseServerAdresse(baseUrl);
  if (server.art === 'unbrauchbar') {
    log('writeWorkspaceFiles: no usable server address, nothing written');
    return { weg: 'kein-ordner' };
  }
  const activeFile = vscode.window.activeTextEditor?.document.uri.fsPath
    ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const gitRoot = activeFile ? await findGitRoot(activeFile) : undefined;
  const targetRoot = gitRoot ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

  // Windsurf liest nur seine Datei im Heimordner, dafuer braucht es keinen Projektordner.
  if (vscode.workspace.isTrusted && programmName(vscode.env.appName) === 'windsurf') {
    await schluesselInsHeim(apiKey, instanceId);
    windsurfStand = await bindeWindsurfAn(os.homedir(), baseUrl, instanceId);
    log('windsurf mcp', windsurfStand);
  }
  if (!targetRoot) return { weg: 'kein-ordner' };

  // Nichts schreiben, solange der Ordner nicht vertraut ist (Workspace Trust).
  // Alle Aufrufer laufen erst nach dem Vertrauen; das hier ist der Gurt zum Hosentraeger.
  if (!vscode.workspace.isTrusted) return { weg: 'kein-ordner' };

  // Der Schluessel gehoert in den Heimordner (~/.cachly/credentials.json), NIE
  // in eine Projektdatei: `git add .` checkt sie ein. Der MCP-Server und die
  // Hooks lesen ihn dort selbst (lib/schluessel.ts). Erst dort ablegen, dann
  // die Projektdateien schreiben — und Altbestand aus frueheren Fassungen
  // gleich mitnehmen, mit Meldung.
  await schluesselInsHeim(apiKey, instanceId);
  await bereinigeProjektAltbestand('write', [targetRoot], apiKey);

  // .mcp.json — merge cachly entry; preserve all other MCP servers the user has configured.
  // Nur Adresse und Kennung, kein Schluessel.
  const mcpPath = path.join(targetRoot, '.mcp.json');
  let rawMcp: string | undefined;
  try {
    rawMcp = Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.file(mcpPath))).toString('utf8');
  } catch { /* new file */ }
  const mcpNeu = fuegeInMcpJsonEin(rawMcp, baseUrl, instanceId);
  if (mcpNeu === undefined) {
    // vscode-2 (03.11.2026): kaputte .mcp.json nicht ueberschreiben, sonst sind die anderen Server weg.
    log('.mcp.json exists but is not valid JSON — left untouched', mcpPath);
    void vscode.window.showWarningMessage(
      'Cachly: your .mcp.json could not be read, so it was not changed. Fix the JSON, then run "Cachly: Set up" again.',
    );
  } else {
    await writeFileContent(mcpPath, mcpNeu);
  }

  // .vscode/mcp.json — only where Copilot cannot see .mcp.json (see lib/copilotMcp.ts).
  let copilot: CopilotAnbindung | undefined;
  try {
    copilot = await bindeCopilotAn({
      arbeitsordner: (activeFile && vscode.workspace.getWorkspaceFolder(vscode.Uri.file(activeFile))?.uri.fsPath)
        || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath,
      mcpJsonOrdner: targetRoot, vscodeVersion: vscode.version, appName: vscode.env.appName,
      apiKey, instanceId, apiUrl: baseUrl,
    });
    log('copilot mcp', copilot);
  } catch (e) { log('copilot mcp: .vscode/mcp.json not written', (e as Error).message); }

  // Instruction/rules files — write the SAME marked block to every AI tool's
  // convention so a user on any harness gets the full lifecycle protocol:
  // CLAUDE.md (Claude Code), AGENTS.md (Codex/agents), copilot-instructions.md
  // (Copilot), .windsurfrules (Windsurf), .clinerules (Cline). Cursor uses a
  // frontmatter .mdc handled separately below. Marker-based + idempotent: we
  // replace only our section and never wipe the user's content.
  // Cross-Harness Tier A — see docs/make_cachly_great_again.md §6.7.
  const BRAIN_START = '<!-- cachly-brain-start -->';
  const BRAIN_END = '<!-- cachly-brain-end -->';
  const brainBlock = `${BRAIN_START}\n${buildCopilotInstructions(instanceId)}${BRAIN_END}`;

  try { await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(targetRoot, '.github'))); } catch { /* exists */ }
  const instructionTargets = [
    path.join(targetRoot, 'CLAUDE.md'),
    path.join(targetRoot, 'AGENTS.md'),
    path.join(targetRoot, '.github', 'copilot-instructions.md'),
    path.join(targetRoot, '.windsurfrules'),
    path.join(targetRoot, '.clinerules'),
  ];
  for (const instructionsPath of instructionTargets) {
    // Ein Schreibfehler an EINER Datei (Rechte, schreibgeschuetzt) darf die
    // uebrigen nicht verhindern: er wird ins Protokoll geschrieben, weiter geht es.
    try {
    let existingInstructions = '';
    try {
      const rawInstr = await vscode.workspace.fs.readFile(vscode.Uri.file(instructionsPath));
      existingInstructions = Buffer.from(rawInstr).toString('utf8');
    } catch { /* new file */ }
    let newInstructions: string;
    if (existingInstructions.includes(BRAIN_START) && existingInstructions.includes(BRAIN_END)) {
      // Replace only our section between the markers; everything else stays
      const before = existingInstructions.substring(0, existingInstructions.indexOf(BRAIN_START));
      const after = existingInstructions.substring(existingInstructions.indexOf(BRAIN_END) + BRAIN_END.length);
      newInstructions = before + brainBlock + after;
    } else if (existingInstructions.trim().length > 0) {
      // File has existing user content — append our section
      newInstructions = existingInstructions.trimEnd() + '\n\n' + brainBlock + '\n';
    } else {
      newInstructions = brainBlock + '\n';
    }
    await writeFileContent(instructionsPath, newInstructions);
    } catch (e) {
      log('instructions file not written', instructionsPath, (e as Error).message);
    }
  }

  // Cursor: .cursor/rules/cachly.mdc — YAML frontmatter (alwaysApply) makes the
  // block active every request. Frontmatter lives outside the brain markers, so
  // idempotent marker-replacement leaves it intact.
  try {
    await vscode.workspace.fs.createDirectory(vscode.Uri.file(path.join(targetRoot, '.cursor', 'rules')));
    const mdcPath = path.join(targetRoot, '.cursor', 'rules', 'cachly.mdc');
    const frontmatter =
      '---\n' +
      'description: Cachly AI Brain — persistent memory protocol (recall before tasks, learn after fixes)\n' +
      'alwaysApply: true\n' +
      '---\n\n';
    let existingMdc = '';
    try {
      existingMdc = Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.file(mdcPath))).toString('utf8');
    } catch { /* new file */ }
    let newMdc: string;
    if (existingMdc.includes(BRAIN_START) && existingMdc.includes(BRAIN_END)) {
      const before = existingMdc.substring(0, existingMdc.indexOf(BRAIN_START));
      const after = existingMdc.substring(existingMdc.indexOf(BRAIN_END) + BRAIN_END.length);
      newMdc = before + brainBlock + after;
    } else if (existingMdc.trim().length > 0) {
      newMdc = existingMdc.trimEnd() + '\n\n' + brainBlock + '\n';
    } else {
      newMdc = frontmatter + brainBlock + '\n';
    }
    await writeFileContent(mdcPath, newMdc);
  } catch { /* non-fatal */ }

  // .vscode/settings.json — bind instance to this git root
  const vsDir = path.join(targetRoot, '.vscode');
  try { await vscode.workspace.fs.createDirectory(vscode.Uri.file(vsDir)); } catch { /* exists */ }
  const settingsPath = path.join(vsDir, 'settings.json');
  let existing: Record<string, unknown> = {};
  let settingsReadOk = true;
  let settingsText: string | undefined;
  try {
    const raw = await vscode.workspace.fs.readFile(vscode.Uri.file(settingsPath));
    // JSONC-tolerant: plain JSON.parse throws on comments/trailing commas, which
    // would reset `existing` to {} and WIPE the user's entire settings.json.
    settingsText = Buffer.from(raw).toString('utf8');
    // Leere Datei = leeres Objekt (03.11.2026); sonst schluege JSON.parse('') fehl und der Schluessel kaeme nie hinein.
    existing = settingsText.trim() === '' ? {} : parseJsonc(settingsText);
  } catch (e) {
    // Distinguish "file doesn't exist" (fine) from "file exists but unparseable"
    // (must NOT overwrite — that would destroy the user's settings).
    try {
      await vscode.workspace.fs.stat(vscode.Uri.file(settingsPath));
      settingsReadOk = false; // exists but couldn't parse → leave it alone
      log('settings.json exists but could not be parsed — not overwriting', (e as Error).message);
    } catch { /* truly new file */ }
  }
  if (settingsReadOk && existing['cachly.instanceId'] !== instanceId) {
    // vscode-9 (03.11.2026): Kommentare und Kommas des Nutzers bleiben. Steht der Wert schon
    // richtig da, wird nichts geschrieben; steht er anders da, wird nur dieser Wert getauscht.
    // Fehlt der Schluessel (Normalfall bei neuen Nutzern), wird er per Texteingriff eingefuegt,
    // damit Kommentare und Formatierung bleiben; nur bei Nicht-Objekt/leer wird neu geschrieben.
    const neu = settingsText !== undefined && 'cachly.instanceId' in existing
      ? ersetzeStringWert(settingsText, 'cachly.instanceId', instanceId)
      : settingsText !== undefined && settingsText.trim() !== ''
        ? fuegeStringWertEin(settingsText, 'cachly.instanceId', instanceId)
        : undefined;
    existing['cachly.instanceId'] = instanceId;
    await writeFileContent(settingsPath, neu ?? JSON.stringify(existing, null, 2));
  }

  // .git/hooks/post-commit — CLS (Continuous Learning Stream): auto-learns every
  // commit into the brain. Mirrors the MCP autopilot so VS-Code-only users get
  // ambient learning too. Best-effort, idempotent, preserves existing hooks.
  // Ohne Schluessel: `cls-ingest` findet ihn selbst im Heimordner.
  await installiereClsHook(targetRoot, instanceId, log, baseUrl);

  // .claude/hooks + settings.json — Ambient Recall (push-based memory) for
  // users who also run Claude Code in this workspace. Mirrors the MCP `init`
  // so recall/briefing/auto-learn happen automatically, no manual calls.
  // Dieselben Skripte und dasselbe Buendel wie `setup`; kein Schluessel darin.
  await installiereAmbientHooks(targetRoot, instanceId, buendelPfad(), log, baseUrl);

  // .github/hooks: dieselbe Einblendung fuer GitHub Copilot (lib/projektHooks.ts).
  await installiereCopilotHooks(targetRoot, instanceId, buendelPfad(), log, baseUrl);

  // CI scaffold — auto-detect GitHub vs GitLab from the origin remote and write
  // the matching config (GitHub Action workflow or GitLab include). Idempotent.
  await writeCiConfig(targetRoot, instanceId, server);

  const m = extensionContext.globalState.get<Record<string, string>>('gitRootInstanceMap', {});
  m[targetRoot] = instanceId;
  void extensionContext.globalState.update('gitRootInstanceMap', m);

  // Was schon vorher im Projekt lag und oben nicht neu geschrieben wurde: CI-Dateien, Hooks anderer Editoren.
  await zieheProjekteNach([targetRoot], server, apiKey, { instanceId });
  if (server.art === 'eigen') nativeMcpHandle?.refresh();

  // Ein neues Brain ist leer: die Git-Geschichte dieses Projekts einlesen (lib/startwissen.ts).
  void startwissenAnstossen({ ordner: targetRoot, apiKey, instanceId, apiUrl: baseUrl });
  return copilot;
}

// ── Schluessel im Heimordner statt im Projekt ────────────────────────────────
//
// Siehe lib/schluessel.ts. Der Schluessel liegt in ~/.cachly/credentials.json;
// der MCP-Server findet ihn dort bei jedem Start, die Hooks ebenso. Eine
// Projektdatei, die die Erweiterung schreibt, enthaelt ihn nie.

/** Das Hook-Buendel, das die Erweiterung mitbringt (hooks/ neben package.json). */
function buendelPfad(): string {
  return path.join(extensionContext.extensionPath, 'hooks', HOOK_BUENDEL);
}

const HEIM_SCHLUESSEL_STAND = 'cachly.homeKeyFingerprint';
let heimKonfliktGefragt = false;
let heimFehlerGemeldet = false;

/** Ersetzen darf die Erweiterung nur einen Schluessel, den sie selbst dorthin gelegt hat. */
function darfHeimSchluesselErsetzen(alt: string): boolean {
  const mein = extensionContext?.globalState.get<string>(HEIM_SCHLUESSEL_STAND);
  return !!mein && schluesselFingerabdruck(alt) === mein;
}

async function schluesselInsHeim(apiKey: string, instanceId: string, erzwingen = false): Promise<HeimAblage | undefined> {
  if (!isValidApiKey(apiKey)) return undefined;
  const ergebnis = await legeSchluesselImHeimAb({ apiKey, instanceId, darfErsetzen: darfHeimSchluesselErsetzen, erzwingen });
  if (ergebnis.zustand === 'geschrieben' || ergebnis.zustand === 'unveraendert') {
    void extensionContext.globalState.update(HEIM_SCHLUESSEL_STAND, schluesselFingerabdruck(apiKey));
    // Hooks lesen ihn dort: Wer bisher keinen fand, sendet ab jetzt. Angehaengt, nicht abgewartet.
    if (ergebnis.zustand === 'geschrieben') void gleicheServerAb('home key');
  } else if (ergebnis.zustand === 'konflikt') {
    log('credentials.json holds a different key — left alone');
    frageNachHeimKonflikt(apiKey, instanceId);
  } else if (ergebnis.zustand === 'fehler') {
    log('credentials.json not written', ergebnis.grund);
    if (!heimFehlerGemeldet) {
      heimFehlerGemeldet = true;
      void vscode.window.showWarningMessage(heimFehlerText(ergebnis.grund));
    }
  }
  return ergebnis;
}

function frageNachHeimKonflikt(apiKey: string, instanceId: string): void {
  if (heimKonfliktGefragt) return;
  heimKonfliktGefragt = true;
  void vscode.window
    .showWarningMessage(HEIM_KONFLIKT_MELDUNG, HEIM_KONFLIKT_ERSETZEN, HEIM_KONFLIKT_BEHALTEN)
    .then(async (wahl) => {
      if (wahl !== HEIM_KONFLIKT_ERSETZEN) return;
      const r = await schluesselInsHeim(apiKey, instanceId, true);
      if (r && (r.zustand === 'geschrieben' || r.zustand === 'unveraendert')) {
        await nacheinander(() => bereinigeProjektAltbestand('konflikt'));
      }
    });
}

/** Arbeitsordner, ihre Git-Wurzeln und die Git-Wurzel der geoeffneten Datei. */
async function projektOrdner(): Promise<string[]> {
  const aus = new Set<string>();
  const ab = async (dir: string) => {
    aus.add(dir);
    const g = await findGitRoot(path.join(dir, '_'));
    if (g) aus.add(g);
  };
  for (const f of vscode.workspace.workspaceFolders ?? []) await ab(f.uri.fsPath);
  const aktiv = vscode.window.activeTextEditor?.document.uri.fsPath;
  if (aktiv) {
    const g = await findGitRoot(aktiv);
    if (g) aus.add(g);
  }
  return [...aus];
}

let altbestandLaeuft = false;

/** Neues Hook-Buendel in Projekte, in denen schon eines liegt (nur in vertrauten Ordnern). */
async function buendelImProjektAuffrischen(): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  try {
    await frischeBuendelAuf(await projektOrdner(), buendelPfad(), log);
  } catch (e) {
    log('Hook bundle refresh failed (non-critical)', (e as Error).message);
  }
}

/** Was in einen vorhandenen Hook gehoert: beim Server von cachly nichts, dann bleibt eine Adresse, die schon dort steht. */
function hookServer(server: ServerAdresse): string | undefined {
  return server.art === 'standard' ? undefined : server.url;
}

/** Nennt nur das Projekt in diesem Fenster einen eigenen Server, bleibt alles andere auf dem Rechner, wie es ist. */
function giltNurHier(server: ServerAdresse): boolean {
  return server.art === 'unbrauchbar' && server.grund === 'nur-im-projekt';
}

/** Texte, die in dieser Sitzung schon gemeldet wurden: derselbe kommt nur einmal. */
const gemeldeterNachzug = new Set<string>();

/**
 * Traegt den Server in alles ein, was in diesen Ordnern ohne die Erweiterung laeuft (lib/serverNachziehen.ts).
 * Nur in der Schlange rufen (nacheinander): Es liest und schreibt dieselben Dateien wie die Einrichtung.
 *
 * `offen` sind die Projekte dieses Fensters; ihr Brain steht in ihren Einstellungen. Bei `weitere` zaehlen nur
 * der Schluessel und das Brain dieser Erweiterung: Dort sieht der Mensch gerade nicht hin.
 */
async function zieheProjekteNach(
  offen: string[], server: ServerAdresse, apiKey: string,
  { instanceId = '', weitere = [], beimStart = false }: { instanceId?: string; weitere?: string[]; beimStart?: boolean } = {},
): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  try {
    const karte = extensionContext.globalState.get<Record<string, string>>('gitRootInstanceMap', {});
    const stufen = vscode.workspace.getConfiguration('cachly').inspect<string>('instanceId');
    const eigene = [instanceId, stufen?.globalValue];
    const heim = os.homedir();
    const programm = programmName(vscode.env.appName);
    const ergebnis = await zieheServerNach({
      ordner: [...offen, ...weitere],
      server,
      instanzen: (o) => (o !== undefined && offen.includes(o) ? [...eigene, stufen?.workspaceValue, karte[o], instanzAusProjekt(o)] : eigene)
        .map(validInstanceIdOrEmpty),
      eigenerSchluessel: apiKey,
      heimSchluessel: await liesHeimSchluessel(),
      weitereMcpDateien: giltNurHier(server) ? []
        : programm === 'cursor' ? [path.join(heim, '.cursor', 'mcp.json')]
          : programm === 'windsurf' ? [windsurfMcpPfad(heim)] : [],
      log,
    });
    if (ergebnis.umgestellt.length + ergebnis.angepasst.length + ergebnis.offen.length === 0) return;
    log(`server address in project files: ${server.art === 'unbrauchbar' ? 'blocked' : server.url}`, ergebnis);

    // Auch im Ruhemodus: Der Schluessel kann schon an einen anderen Server gegangen sein. Bei einer unbrauchbaren Adresse
    // nur beim Start: Spaeter hat der Mensch sie gerade erst eingetragen, und bis dahin war cachly der richtige Server.
    const text = server.art === 'eigen' || beimStart ? nachzugText(server, ergebnis, offen) : '';
    if (!text || gemeldeterNachzug.has(text)) return;
    gemeldeterNachzug.add(text);
    void vscode.window.showWarningMessage(`🧠 cachly: ${text}`, 'Show files').then((wahl) => {
      if (wahl === 'Show files') getOutputChannel().show(true);
    });
  } catch (e) {
    log('server address check failed (non-critical)', (e as Error).message);
  }
}

/** Das Brain aus .vscode/settings.json des Ordners. */
function instanzAusProjekt(ordner: string): unknown {
  try {
    return parseJsonc(fs.readFileSync(path.join(ordner, '.vscode', 'settings.json'), 'utf8'))['cachly.instanceId'];
  } catch {
    return undefined;
  }
}

/** Ordner, die in dieser Sitzung schon auf dem eingestellten Server sind. */
const abgeglichen = new Set<string>();

/** Womit alle bekannten Projekte zuletzt abgeglichen wurden: Server und Schluessel (nur Fingerabdruecke). */
const ABGLEICH_STAND = 'cachly.serverAbgleich';

/**
 * Bringt die Projekte auf den eingestellten Server: beim Start, nach einer neuen Einstellung und wenn ein
 * Projekt dazukommt. Bei einem neuen Server oder Schluessel auch die, die diese Erweiterung frueher
 * eingerichtet hat und die gerade nicht offen sind: Claude Code laeuft dort auch ohne VS Code.
 */
function gleicheServerAb(ausloeser: string): Promise<void> {
  return nacheinander(async () => {
    if (neueAdresseTimer) return; // kommt mit der neuen Adresse
    const config = vscode.workspace.getConfiguration('cachly');
    const server = serverAdresse(config);
    const apiKey = config.get<string>('apiKey', '').trim();
    const offen = await projektOrdner();

    const heim = await liesHeimSchluessel();
    const stand = JSON.stringify([server.url, ...[apiKey, heim].map((k) => (k ? schluesselFingerabdruck(k) : ''))]);
    const zuletzt = extensionContext.globalState.get<string>(ABGLEICH_STAND);
    const neu = !giltNurHier(server) && (zuletzt === undefined ? server.art !== 'standard' : zuletzt !== stand);
    const weitere = neu ? await andereProjekte(offen) : [];

    log(`server address check (${ausloeser}): ${server.art}, ${offen.length + weitere.length} project(s)`);
    await zieheProjekteNach(offen, server, apiKey, { weitere, beimStart: ausloeser === 'start' });
    for (const o of offen) abgeglichen.add(o);
    if (neu) await extensionContext.globalState.update(ABGLEICH_STAND, stand);
  });
}

/** Projekte, die diese Erweiterung kennt und die gerade nicht offen sind. Ein Laufwerk, das nicht antwortet, haelt nichts auf. */
async function andereProjekte(offen: string[]): Promise<string[]> {
  const aus: string[] = [];
  for (const o of Object.keys(extensionContext.globalState.get<Record<string, string>>('gitRootInstanceMap', {}))) {
    if (offen.includes(o)) continue;
    let frist: NodeJS.Timeout | undefined;
    const da = await Promise.race([
      fs.promises.access(o).then(() => true, () => false),
      new Promise<boolean>((r) => { frist = setTimeout(() => r(false), 2000); }),
    ]);
    clearTimeout(frist);
    if (da) aus.push(o);
  }
  return aus;
}

/** Eine Datei aus einem Repository, das in diesem Fenster noch nicht dran war. */
async function gleicheNeuesProjektAb(datei: vscode.Uri | undefined): Promise<void> {
  if (datei?.scheme !== 'file') return;
  const wurzel = await findGitRoot(datei.fsPath);
  if (wurzel && !abgeglichen.has(wurzel)) await gleicheServerAb('new project');
}

/**
 * Altbestand: Schluessel, die eine aeltere Fassung der Erweiterung in die
 * Projektdateien geschrieben hat (.mcp.json, .claude/hooks, .git/hooks), kommen
 * heraus und liegen danach im Heimordner. Fremde Eintraege und Dateien bleiben.
 * Die Meldung erscheint nur, wenn wirklich ein Schluessel gefunden wurde.
 */
async function bereinigeProjektAltbestand(ausloeser: string, ordner?: string[], schluessel?: string): Promise<AltbestandErgebnis | undefined> {
  if (!vscode.workspace.isTrusted || altbestandLaeuft) return undefined;
  altbestandLaeuft = true;
  try {
    const config = vscode.workspace.getConfiguration('cachly');
    const eigener = (schluessel ?? config.get<string>('apiKey', '')).trim();
    const instanceId = config.get<string>('instanceId', '').trim();
    const ergebnis = await bereinigeAltbestand({
      ordner: ordner ?? (await projektOrdner()),
      eigenerSchluessel: isValidApiKey(eigener) ? eigener : '',
      instanceId: instanceId || undefined,
      buendelQuelle: buendelPfad(),
      apiUrl: hookServer(serverAdresse(config)),
      darfErsetzen: darfHeimSchluesselErsetzen,
      log,
    });
    if (ergebnis.heimSchluessel && ergebnis.heimSchluessel === eigener) {
      void extensionContext.globalState.update(HEIM_SCHLUESSEL_STAND, schluesselFingerabdruck(eigener));
    }
    if (ergebnis.heim?.zustand === 'konflikt' && isValidApiKey(eigener)) frageNachHeimKonflikt(eigener, instanceId);
    if (ergebnis.fremd.length) log(`Altbestand (${ausloeser}): foreign key left untouched in`, ergebnis.fremd);
    if (ergebnis.bereinigt.length || ergebnis.offen.length) {
      log(`Altbestand (${ausloeser}): key removed from project files`, { bereinigt: ergebnis.bereinigt, offen: ergebnis.offen });
      void vscode.window
        .showWarningMessage(altbestandText(ergebnis.bereinigt.length > 0, ergebnis.offen), ALTBESTAND_KNOPF)
        .then((wahl) => { if (wahl === ALTBESTAND_KNOPF) void vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev')); });
    }
    return ergebnis;
  } catch (e) {
    log('Altbestand check failed (non-critical)', (e as Error).message);
    return undefined;
  } finally {
    altbestandLaeuft = false;
  }
}

// ── CI provider auto-detection ───────────────────────────────────────────────

type CiHost = 'github' | 'gitlab' | undefined;

/**
 * Detect whether the repo's origin remote points at GitHub or GitLab by reading
 * .git/config. Returns undefined when there's no recognizable remote (so we
 * write nothing rather than guess). Never throws.
 */
async function detectGitRemoteHost(targetRoot: string): Promise<CiHost> {
  // vscode-8 (03.11.2026): Rechnername statt Teilstring, und .git-Dateien (Worktree, Submodul).
  return erkenneGitHost(targetRoot);
}

const CI_BRAIN_MARKER = 'cachly-brain';

/**
 * Write a ready-to-use CI scaffold matching the detected host:
 *   GitHub → .github/workflows/cachly.yml (uses cachly-dev/cachly-action)
 *   GitLab → include block appended to .gitlab-ci.yml (uses the GitLab template)
 * Idempotent and non-destructive: never overwrites an existing cachly CI file,
 * and for GitLab only appends our include once (marker-guarded). Best-effort.
 */
async function writeCiConfig(targetRoot: string, instanceId: string, server: ServerAdresse): Promise<void> {
  // Ohne `api-url` sendet die CI den Schluessel und den Text jedes Pull Requests an api.cachly.dev.
  const mitServer = (text: string) => (server.art === 'eigen' ? setzeInCi(text, server.url, () => true) : text);
  try {
    const host = await detectGitRemoteHost(targetRoot);
    if (!host) return;

    if (host === 'github') {
      const wfDir = path.join(targetRoot, '.github', 'workflows');
      const wfPath = path.join(wfDir, 'cachly.yml');
      if (fs.existsSync(wfPath)) return; // don't clobber an existing workflow
      await fs.promises.mkdir(wfDir, { recursive: true });
      await fs.promises.writeFile(wfPath, mitServer(buildGithubWorkflow(instanceId)), 'utf8');
      log('Wrote .github/workflows/cachly.yml');
      return;
    }

    // GitLab — merge an include into .gitlab-ci.yml (create if absent).
    const ciPath = path.join(targetRoot, '.gitlab-ci.yml');
    let existing = '';
    try { existing = await fs.promises.readFile(ciPath, 'utf8'); } catch { /* new file */ }
    if (existing.includes(CI_BRAIN_MARKER)) return; // already wired
    const block = mitServer(buildGitlabInclude(instanceId));
    const merged = existing.trim().length > 0 ? existing.trimEnd() + '\n\n' + block : block;
    await fs.promises.writeFile(ciPath, merged, 'utf8');
    log('Wired Cachly Brain into .gitlab-ci.yml');
  } catch (e) {
    log('CI config write skipped (non-critical)', (e as Error).message);
  }
}

function buildGithubWorkflow(instanceId: string): string {
  return `# ${CI_BRAIN_MARKER}: auto-generated by the Cachly Brain VS Code extension.
# Learns from merged commits and predicts MR/PR failures. Set CACHLY_API_KEY in
# your repo secrets (Settings → Secrets and variables → Actions).
name: Cachly Brain

on:
  push:
    branches: [main]
  pull_request:

jobs:
  learn:
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 20
      - uses: cachly-dev/cachly-action@v1
        with:
          mode: learn
          api-key: \${{ secrets.CACHLY_API_KEY }}
          instance-id: ${instanceId}

  scan:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: cachly-dev/cachly-action@v1
        with:
          mode: scan
          api-key: \${{ secrets.CACHLY_API_KEY }}
          instance-id: ${instanceId}
          pr-number: \${{ github.event.number }}
          pr-title: \${{ github.event.pull_request.title }}
          pr-body: \${{ github.event.pull_request.body }}
`;
}

function buildGitlabInclude(instanceId: string): string {
  return `# ${CI_BRAIN_MARKER}: auto-generated by the Cachly Brain VS Code extension.
# Set CACHLY_API_KEY (masked) and confirm CACHLY_INSTANCE_ID in
# Settings → CI/CD → Variables. Docs: https://cachly.dev/docs/setup
include:
  - remote: 'https://raw.githubusercontent.com/cachly-dev/cachly-action/v1/templates/cachly.gitlab-ci.yml'

variables:
  CACHLY_INSTANCE_ID: "${instanceId}"

cachly-learn:
  extends: .cachly_learn
  rules:
    - if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'

cachly-scan:
  extends: .cachly_scan
  rules:
    - if: '$CI_PIPELINE_SOURCE == "merge_request_event"'
`;
}

// ── Zero-Config Framework Detection ──────────────────────────────────────────

async function detectAndSuggestFrameworks(context: vscode.ExtensionContext) {
  const config = vscode.workspace.getConfiguration('cachly');
  if (!config.get<string>('apiKey') || !config.get<string>('instanceId')) return;

  // Only run once per workspace
  const wsKey = `frameworkDetected:${vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? ''}`;
  if (context.workspaceState.get<boolean>(wsKey, false)) return;

  const frameworks: string[] = [];
  const suggestions: string[] = [];

  // package.json
  try {
    const pkgFiles = await vscode.workspace.findFiles('package.json', '**/node_modules/**', 1);
    if (pkgFiles.length > 0) {
      const raw = Buffer.from(await vscode.workspace.fs.readFile(pkgFiles[0])).toString();
      const pkg = JSON.parse(raw);
      const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      if (deps['next']) { frameworks.push('Next.js'); suggestions.push('deploy:nextjs', 'api:routes'); }
      if (deps['react']) { frameworks.push('React'); suggestions.push('code:react'); }
      if (deps['vue']) { frameworks.push('Vue.js'); suggestions.push('code:vue'); }
      if (deps['@nestjs/core']) { frameworks.push('NestJS'); suggestions.push('api:nestjs'); }
      if (deps['express']) { frameworks.push('Express'); suggestions.push('api:express'); }
      if (deps['fastify']) { frameworks.push('Fastify'); suggestions.push('api:fastify'); }
      if (deps['langchain']) { frameworks.push('LangChain JS'); suggestions.push('ai:langchain'); }
      if (deps['openai']) { frameworks.push('OpenAI JS'); suggestions.push('ai:openai'); }
    }
  } catch { /* no package.json */ }

  // go.mod
  try {
    const goFiles = await vscode.workspace.findFiles('go.mod', undefined, 1);
    if (goFiles.length > 0) {
      const raw = Buffer.from(await vscode.workspace.fs.readFile(goFiles[0])).toString();
      if (raw.includes('gin-gonic')) { frameworks.push('Gin'); suggestions.push('api:gin'); }
      if (raw.includes('gofiber')) { frameworks.push('Fiber'); suggestions.push('api:fiber'); }
      if (raw.includes('google.golang.org/grpc')) { frameworks.push('gRPC'); suggestions.push('api:grpc'); }
      if (raw.includes('langchain')) { frameworks.push('LangChain Go'); suggestions.push('ai:langchain'); }
    }
  } catch { /* no go.mod */ }

  // requirements.txt / pyproject.toml
  try {
    const pyFiles = await vscode.workspace.findFiles('{requirements*.txt,pyproject.toml}', undefined, 3);
    for (const f of pyFiles) {
      const raw = Buffer.from(await vscode.workspace.fs.readFile(f)).toString().toLowerCase();
      if (raw.includes('langchain')) { frameworks.push('LangChain Python'); suggestions.push('ai:langchain'); }
      if (raw.includes('fastapi')) { frameworks.push('FastAPI'); suggestions.push('api:fastapi'); }
      if (raw.includes('django')) { frameworks.push('Django'); suggestions.push('api:django'); }
      if (raw.includes('flask')) { frameworks.push('Flask'); suggestions.push('api:flask'); }
      if (raw.includes('openai')) { frameworks.push('OpenAI Python'); suggestions.push('ai:openai'); }
    }
  } catch { /* no requirements */ }

  if (frameworks.length === 0) return;

  await context.workspaceState.update(wsKey, true);
  const unique = [...new Set(frameworks)];

  if (!claimInterrupt()) return; // once-per-workspace already, and never urgent
  const action = await vscode.window.showInformationMessage(
    `🧠 Cachly detected: ${unique.join(', ')}. Load relevant Brain lessons for this stack?`,
    'Load Lessons',
    'Dismiss',
  );
  if (action === 'Load Lessons') {
    showLessonsPanel();
  }
}

// ── CodeLens Provider ─────────────────────────────────────────────────────────

class CachlyCodeLensProvider implements vscode.CodeLensProvider {
  async provideCodeLenses(document: vscode.TextDocument): Promise<vscode.CodeLens[]> {
    const config = vscode.workspace.getConfiguration('cachly');
    const instanceId = await getEffectiveInstanceId();
    if (!config.get<string>('apiKey') || !instanceId) return [];
    if (!config.get<boolean>('codeLens', true)) return [];
    if (!lastHealth || lastHealth.topLessons.length === 0) return [];

    const fileName = document.fileName.toLowerCase();
    const { hier: relevant, woanders } = trenneFuer(lastHealth.topLessons.filter((l) => {
      const parts = l.topic.toLowerCase().split(':');
      return parts.some((p) => p.length >= 3 && fileName.includes(p));
    }), { datei: document.fileName });

    if (relevant.length === 0) return [];

    const range = new vscode.Range(0, 0, 0, 0);
    const plural = relevant.length > 1 ? 's' : '';
    return [
      new vscode.CodeLens(range, {
        title: `🧠 cachly: ${relevant.length} Brain lesson${plural} for this file — click to view`,
        tooltip: ausgeblendet(woanders) || undefined,
        command: 'cachly.showLessons',
      }),
    ];
  }
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────

/**
 * Der Weg ins Netz, den jede Anfrage dieser Datei nimmt. Eine Adresse ohne http(s) wird nie
 * gesendet: Ist `cachly.apiUrl` unbrauchbar, endet hier jede Anfrage, auch eine vergessene.
 */
function transport(url: string): typeof https | typeof http {
  const { protocol } = new URL(url);
  if (protocol === 'https:') return https;
  if (protocol === 'http:') return http;
  throw new Error('the server address in "cachly.apiUrl" is not usable, nothing was sent');
}

function httpPostForm(url: string, params: Record<string, string>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const body = Object.entries(params)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    const mod = transport(url);
    const req = mod.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 10000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(null); } });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.write(body);
    req.end();
  });
}

// HttpError carries the response status so callers can distinguish auth failures
// (401/403) from transient network issues and bail out of polling loops early.
class HttpError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super(`HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

/**
 * 03.11.2026 (vscode-4): Der Server hat Schluessel oder Brain abgelehnt (401/403/404).
 * Ein neuer Versuch aendert daran nichts; erst ein neuer Schluessel hilft.
 * 14.12.2026: 402 gehoert dazu. Nach dem Ablauf darf man lesen, aber nicht
 * speichern (api/internal/middleware/kulanz.go); das ist kein "offline".
 */
export function istAbgelehnt(e: unknown): boolean {
  return e instanceof HttpError && (e.status === 401 || e.status === 402 || e.status === 403 || e.status === 404);
}

function istNurLesen(e: unknown): boolean {
  return e instanceof HttpError && e.status === 402;
}

/** Die Lektion liegt lokal: sagt, warum, und fuehrt mit einem Klick zurueck. */
function meldeNurLesen(apiKey: string, wartend: number): void {
  schreibenGesperrt = true;
  const testBrain = istSofortTestSchluessel(apiKey);
  const knopf = testBrain ? 'Link account' : 'Sign in';
  void vscode.window.showWarningMessage(
    `🧠 Lesson kept on this computer (${wartend} total). The access of this key has ended. Reading still works, saving needs ${testBrain ? 'a free account' : 'a new sign-in'}.`,
    knopf,
  ).then((c) => { if (c === knopf) void (testBrain ? linkAccountCommand() : setupAICommand()); });
}

// ── HTTP helpers ──

/**
 * Every request carries an honest User-Agent.
 *
 * Node's raw https module sends NONE by default. Today that happens to pass
 * our Cloudflare, but the WAF already bans other library signatures
 * (Python-urllib gets 403 error 1010, measured 2026-08-16) — one rule change
 * away from every installed panel going "Unreachable" at once, with nothing
 * in any log naming the extension. An identified client can be allowlisted
 * and found in access logs; an anonymous one can only be debugged by outage.
 */
/**
 * The User-Agent every request carries: `cachly-vscode/<version>`.
 *
 * It is a FUNCTION, not a constant. A module-level constant is evaluated when
 * this file is imported, which can happen before `activate()` has read the
 * real version out of the manifest — the request would then honestly announce
 * a version that is merely the placeholder. Reading it per request costs a
 * string concatenation and is always current.
 *
 * The server stores this string on the tenant that a call creates
 * (tenants.signup_client), which is the only way to tell an own self-test
 * apart from a stranger's first install.
 */
function userAgent(): string {
  const fromManifest = (vscode.extensions.getExtension(EXTENSION_ID)?.packageJSON as { version?: string } | undefined)?.version;
  return `cachly-vscode/${fromManifest ?? extensionVersion}`;
}

function apiGet(url: string, apiKey: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const mod = transport(url);
    const req = mod.get(url, {
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Accept': 'application/json', 'User-Agent': userAgent() },
      timeout: 5000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        let parsed: unknown = null;
        try { parsed = JSON.parse(data); } catch { /* empty/non-json body */ }
        const status = res.statusCode ?? 0;
        if (status >= 200 && status < 300) { resolve(parsed); return; }
        reject(new HttpError(status, parsed));
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  });
}

/**
 * Jeder Rumpf mit dem Schluessel des Brains (Lektion, Kontext, Abfrage) geht durch die Wache
 * (lib/geheimnisWache.ts): Zugangsdaten und versteckte Zeichen verlassen den Rechner nicht.
 */
function apiPost(url: string, apiKey: string, body: Record<string, unknown>): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const mod = transport(url);
    const sauber = saeubereWerte(body);
    if (sauber.arten.length) log(`removed before sending: ${sauber.arten.join(', ')}`);
    const payload = JSON.stringify(sauber.wert);
    const req = mod.request(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': userAgent(),
        'Accept': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
      },
      timeout: 5000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        let parsed: unknown = null;
        try { parsed = JSON.parse(data); } catch { /* empty/non-json body */ }
        const status = res.statusCode ?? 0;
        if (status >= 200 && status < 300) { resolve(parsed); return; }
        reject(new HttpError(status, parsed));
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.write(payload);
    req.end();
  });
}

/**
 * POST, der JEDEN Status zurueckgibt statt bei Nicht-2xx zu werfen — fuer
 * Link Account (lib/uebernahme.ts), das Absagen nach ihrem Grund unterscheidet.
 * Bei einem Formular-Koerper kommt der Content-Type aus den Koepfen.
 */
const httpPost: Post = (url, headers, body) => new Promise((resolve, reject) => {
  const mod = transport(url);
  const req = mod.request(url, {
    method: 'POST',
    headers: { 'User-Agent': userAgent(), Accept: 'application/json', ...headers, 'Content-Length': Buffer.byteLength(body) },
    // Link Account: Der Server wartet bis zu 60 s, bis das Brain nach dem
    // Neustart sein neues Passwort bestaetigt.
    timeout: 150_000,
  }, (res) => {
    let data = '';
    res.on('data', (c) => data += c);
    res.on('end', () => {
      let parsed: unknown = null;
      try { parsed = JSON.parse(data); } catch { /* empty/non-json body */ }
      resolve({ status: res.statusCode ?? 0, body: parsed });
    });
  });
  req.on('error', reject);
  req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
  req.write(body);
  req.end();
});

/** GET mit Status, Gegenstueck zu httpPost. */
const httpGet: Get = (url, headers) => new Promise((resolve, reject) => {
  const mod = transport(url);
  const req = mod.get(url, { headers: { 'User-Agent': userAgent(), ...headers }, timeout: 10_000 }, (res) => {
    let data = '';
    res.on('data', (c) => data += c);
    res.on('end', () => {
      let parsed: unknown = null;
      try { parsed = JSON.parse(data); } catch { /* empty/non-json body */ }
      resolve({ status: res.statusCode ?? 0, body: parsed });
    });
  });
  req.on('error', reject);
  req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
});

// ── Extension Telemetry ─────────────────────────────────────────────────────
// Only with consent (lib/telemetrie.ts): VS Code telemetry on AND cachly.telemetry.enabled.
// Fire-and-forget; never throws; does not block the calling action.
// Uses a per-session set to avoid spamming repeated events.
const _trackedThisSession = new Set<string>();

/** Bei jedem Ereignis neu gelesen: Ein Nein gilt sofort. */
function telemetrieAn(): boolean {
  const eigene = vscode.workspace.getConfiguration('cachly').inspect<boolean>(TELEMETRIE_EINSTELLUNG);
  return telemetrieErlaubt(vscode.env.isTelemetryEnabled, eigene);
}

/** Bricht ab, was beim Abschalten noch unterwegs ist. */
let telemetrieAbbruch = new AbortController();

/** Beim Start und bei jeder Aenderung eines der beiden Schalter. */
function wendeTelemetrieAn(): void {
  const an = telemetrieAn();
  log('usage statistics', an ? 'on' : 'off');
  if (an) return;
  telemetrieAbbruch.abort();
  telemetrieAbbruch = new AbortController();
}

function trackVSCodeEvent(
  event: string,
  opts?: { apiKey?: string; instanceId?: string; once?: boolean; reason?: string },
): Promise<boolean> {
  if (!telemetrieAn()) return Promise.resolve(false);
  const { apiKey = '', instanceId = '', once = false, reason } = opts ?? {};
  if (once) {
    if (_trackedThisSession.has(event)) return Promise.resolve(false);
    _trackedThisSession.add(event);
  }
  const config = vscode.workspace.getConfiguration('cachly');
  const baseUrl = apiBaseUrl(config);
  const effectiveKey = apiKey || config.get<string>('apiKey', '');
  // Scheitert das Senden (Netz weg), gibt der Merker das Ereignis wieder frei, damit
  // der naechste Aufruf es nachholt. Frueher blieb es fuer die ganze Sitzung verloren.
  // Hinweis: apiPostAnon wirft nur bei Netzfehlern, nicht bei 4xx/5xx-Antworten.
  // Liefert true, sobald die API geantwortet hat (lib/projektSpeicher.ts setzt erst dann
  // seinen Merker). Aufrufer, die nur feuern wollen, ignorieren das Ergebnis.
  return apiPostAnon(`${baseUrl}/api/v1/telemetry/mcp`, {
    event,
    version: extensionVersion,
    // Das Programm (VS Code, Cursor, Windsurf …) und seine Fassung; `source`
    // bleibt 'vscode' fuer diese Erweiterung (lib/programm.ts, Abhakliste 1.3).
    editor: programmName(vscode.env.appName),
    editor_version: editorFassung(vscode.version),
    source: 'vscode',
    instance_id: instanceId,
    // Nur ein Stichwort wie "vscode-mcp-json", nie Pfade oder Namen (API: sauberGrund, 32 Zeichen).
    ...(reason ? { reason } : {}),
  }, effectiveKey, telemetrieAbbruch.signal).then(() => true, () => {
    // Telemetrie darf die UX nie brechen. Nur der Merker wird zurueckgenommen.
    if (once) _trackedThisSession.delete(event);
    return false;
  });
}

/**
 * Meldet, WIE die Anbindung ausging (weg aus lib/copilotMcp.ts), z. B. "mcp-json",
 * "kein-ordner" oder "kaputt". Nur dieses Stichwort, keine Pfade, keine Namen.
 * Ohne Ergebnis (Schreiben ausgefallen) heisst es "unbekannt".
 */
function meldeAnbindung(copilot: CopilotAnbindung | undefined, apiKey: string, instanceId: string): void {
  // Cursor und Windsurf haben eigene Wege; "kein-copilot" allein sagte nichts darueber.
  const weg = cursorAnbindung ? (hatEigenenCursorEintrag() ? 'cursor-eigener' : 'cursor-api')
    : windsurfStand ? `windsurf-${windsurfStand}` : copilot?.weg ?? 'unbekannt';
  trackVSCodeEvent('vscode_mcp_angebunden', { apiKey, instanceId, once: true, reason: weg });
}

/** Der Satz nach dem Einrichten, passend zum Programm. */
function anbindungsSatz(copilot: CopilotAnbindung | undefined): string {
  if (cursorAnbindung) {
    return serverAdresse().art === 'eigen'
      ? "Cursor's Agent starts the cachly tools on this computer, and they talk to your server."
      : "Cursor's Agent talks to the cachly server directly.";
  }
  if (windsurfStand === 'geschrieben' || windsurfStand === 'schon-da') return 'Restart Windsurf to load the cachly tools.';
  if (windsurfStand === 'kaputt') return 'Your Windsurf mcp_config.json could not be read, so it was not changed.';
  return verbindungsSatz(copilot);
}

/** Hat der Nutzer in Cursor selbst schon einen cachly-Server eingetragen? */
function hatEigenenCursorEintrag(): boolean {
  const ordner = [os.homedir(), ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath)];
  return ordner.some((o) => {
    try {
      return hatCachlyMcpEintrag(fs.readFileSync(path.join(o, '.cursor', 'mcp.json'), 'utf8'));
    } catch {
      return false;
    }
  });
}

/** POST without authentication — used for device flow (no API key yet). */
function apiPostAnon(url: string, body: Record<string, unknown>, key = '', signal?: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const mod = transport(url);
    const payload = JSON.stringify(body);
    const req = mod.request(url, {
      method: 'POST',
      // A key (telemetry only) goes in the Authorization header, never in the body.
      headers: anonKopf(payload, userAgent(), key),
      timeout: 8000,
      signal,
    }, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch { resolve(null); } });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.write(payload);
    req.end();
  });
}

// ── WebView panels ────────────────────────────────────────────────────────────

const BRAIN_TITEL = '🧠 Cachly Brain Health';

async function showBrainHealthPanel() {
  if (adresseUnbrauchbar()) return;
  trackVSCodeEvent('vscode_brain_panel_opened', { once: true });
  // Es geht sofort auf, mit dem letzten Stand dieses Brains. Der Abruf dauert bei schlechtem Netz Sekunden, und so
  // lange saehe ein Klick in die Statusleiste aus, als sei nichts geschehen.
  const instanz = await getEffectiveInstanceId();
  if (brainPanel && brainSeite === 'health') brainPanel.reveal(vscode.ViewColumn.Beside, true);
  else {
    showInBrainWebview('health', BRAIN_TITEL, lastHealth && lastHealth.instanz === instanz
      ? buildHealthHtml(lastHealth, true) : '<h1>🧠 Cachly Brain</h1><p class="hint">Loading your Brain…</p>');
  }
  const health = await fetchBrainHealth();
  lastHealth = health;
  if (brainPanel && brainSeite === 'health') brainPanel.webview.html = wrapHtml(buildHealthHtml(health));
}

async function showLessonsPanel() {
  const health = lastHealth ?? await fetchBrainHealth();
  lastHealth = health;
  if (health.topLessons.length === 0) {
    vscode.window.showInformationMessage(
      'No lessons yet. AI assistants store lessons via learn_from_attempts after fixing bugs.',
    );
    return;
  }
  showInBrainWebview('lessons', '📖 Cachly Brain: Lessons', buildLessonsHtml(health, ausgeblendet(statusBereich(health)?.woanders ?? new Map())));
}

function showInBrainWebview(seite: 'health' | 'lessons', title: string, html: string) {
  brainSeite = seite;
  if (brainPanel) {
    brainPanel.title = title;
    brainPanel.webview.html = wrapHtml(html);
    brainPanel.reveal(vscode.ViewColumn.Beside, true);
  } else {
    brainPanel = vscode.window.createWebviewPanel(
      'cachlyBrain', title,
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      // Scripts are CSP-locked to a per-render nonce (see wrapHtml) and only
      // power local interactivity (filter box, toolbar postMessage) — the panel
      // never loads remote code.
      { enableScripts: true, retainContextWhenHidden: true },
    );
    brainPanel.webview.onDidReceiveMessage((msg) => void handleBrainPanelMessage(msg));
    brainPanel.webview.html = wrapHtml(html);
    brainPanel.onDidDispose(() => { brainPanel = undefined; });
  }
}

async function handleBrainPanelMessage(msg: { cmd?: string; text?: string } | undefined): Promise<void> {
  try {
    switch (msg?.cmd) {
      case 'refresh':
      case 'showHealth':
        await showBrainHealthPanel();
        break;
      case 'showLessons':
        await showLessonsPanel();
        break;
      case 'saveLesson':
        await vscode.commands.executeCommand('cachly.saveLesson');
        break;
      case 'doctor':
        await vscode.commands.executeCommand('cachly.diagnose');
        break;
      case 'openSettings':
        await vscode.commands.executeCommand('workbench.action.openSettings', 'cachly');
        break;
      case 'upgrade':
        await vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev/billing'));
        break;
      // Der Knopf am Server-Hinweis. Er ruft den Befehl, den es ohnehin gibt —
      // ein zweiter Weg zum Verknuepfen waere eine zweite Wahrheit.
      case 'link':
        await vscode.commands.executeCommand('cachly.linkAccount');
        break;
      case 'fixConnection':
        await vscode.commands.executeCommand('cachly.fixConnection');
        break;
      case 'setAuthor': {
        const current = vscode.workspace.getConfiguration('cachly').get<string>('authorName') ?? '';
        const name = await vscode.window.showInputBox({
          prompt: 'Your name or handle — lessons you save are attributed to it (Team Brain)',
          placeHolder: 'e.g. heinrich',
          value: current,
        });
        if (name !== undefined) {
          await vscode.workspace.getConfiguration('cachly')
            .update('authorName', name.trim(), vscode.ConfigurationTarget.Global);
          await showBrainHealthPanel();
        }
        break;
      }
      case 'copy':
        if (msg.text) {
          await vscode.env.clipboard.writeText(msg.text);
          vscode.window.setStatusBarMessage('🧠 Copied to clipboard', 2000);
        }
        break;
    }
  } catch (e) {
    log('brain panel message failed', (e as Error).message);
  }
}

// ── HTML builders ─────────────────────────────────────────────────────────────

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** `alt`: der letzte Stand, solange der neue unterwegs ist. */
export function buildHealthHtml(health: BrainHealth, alt = false): string {
  const statusLabel = health.status === 'healthy' ? '✅ Healthy'
    : health.status === 'empty' ? '🌱 Ready (no lessons yet)'
    : health.status === 'setup_needed' ? '🔐 Re-auth needed'
    : health.status === 'degraded' ? '⚠️ Degraded' : '❌ Unreachable';

  // The server counts recalls per calendar month on every plan (total_recall_count in
  // api/internal/handler/instance_handler.go); only limited plans have a cap.
  const monthly = health.recallLimit > 0;
  const recallPct = monthly ? (health.totalRecalls / health.recallLimit) * 100 : 0;
  const overLimit = monthly && health.totalRecalls >= health.recallLimit;

  const usedMB = (health.memoryUsedBytes / (1024 * 1024)).toFixed(1);
  const limitMB = (health.memoryLimitBytes / (1024 * 1024)).toFixed(0);

  const meter = (pct: number, danger = false) =>
    `<div class="meter${danger ? ' danger' : ''}"><span style="width:${Math.round(Math.min(pct, 100))}%"></span></div>`;

  const toolbar = `
    <div class="toolbar">
      <button data-cmd="refresh" title="Re-fetch Brain data">⟳ Refresh</button>
      <button data-cmd="showLessons" title="Browse all lessons">📖 Lessons</button>
      <button data-cmd="saveLesson" title="Save a lesson manually">＋ Save lesson</button>
      <button data-cmd="doctor" title="Run connection diagnostics">🩺 Doctor</button>
      <button data-cmd="openSettings" title="Open cachly settings">⚙ Settings</button>
      <span class="updated">${alt ? 'updating…' : `updated ${new Date().toLocaleTimeString()}`}</span>
    </div>`;

  const banners: string[] = [];
  if (health.abweisung) {
    banners.push(`<div class="banner error">🔐 ${esc(hilfeZu(health.abweisung, false).satz)} <button class="mini" data-cmd="fixConnection">Fix now</button></div>`);
  }
  // Ab spuerbarem Mehrwert, und nur wenn der Server nicht schon selbst zum Verknuepfen rat.
  if (health.testBrain && !health.abweisung && !health.notice && health.lessons >= ADRESSE_SCHWELLE) {
    banners.push(`<div class="banner info">💾 <strong>Save your Trial Brain (${health.lessons} lessons learned)</strong> A free account keeps them and syncs them across your machines. <button class="mini" data-cmd="link">Save to free account</button></div>`);
  }
  if (health.status === 'unreachable') {
    banners.push(`<div class="banner error">🧠 <strong>Offline</strong> — cannot reach the Cachly API. Check your API key, instance ID, and network. <button class="mini" data-cmd="doctor">Run Brain Doctor</button></div>`);
  }
  if (health.pendingLessons > 0) {
    banners.push(`<div class="banner warn">⏳ <strong>${health.pendingLessons} lesson${health.pendingLessons === 1 ? '' : 's'} saved offline</strong> — not yet counted below. ${schreibenGesperrt ? 'Reading still works, saving needs a free account or a new sign-in.' : 'They sync automatically once the Brain is reachable.'}</div>`);
  }
  // Der Satz vom Server steht VOR der Kulanz-Meldung: Er betrifft im Zweifel
  // den Zugang zum eigenen Gedaechtnis, die Kulanz nur ein Kontingent.
  if (health.notice) {
    banners.push(`<div class="banner warn">${esc(health.notice)} <button class="mini" data-cmd="link">Link account</button></div>`);
  }
  if (health.goodwillMessage) {
    banners.push(`<div class="banner info">${esc(health.goodwillMessage)}</div>`);
  }
  if (overLimit) {
    banners.push(`<div class="banner error">🚦 <strong>Monthly recall limit reached</strong> (${health.totalRecalls.toLocaleString()} of ${health.recallLimit.toLocaleString()}). Recalls may be throttled until next month. <button class="mini" data-cmd="upgrade">Upgrade for unlimited</button></div>`);
  } else if (monthly && recallPct >= 80) {
    banners.push(`<div class="banner warn">🚀 <strong>${recallPct.toFixed(0)}% of your monthly recall limit used.</strong> <button class="mini" data-cmd="upgrade">Upgrade for unlimited</button></div>`);
  }

  const cards = `
    <div class="cards">
      <div class="card">
        <div class="card-label">Lessons</div>
        <div class="card-value">${health.lessons.toLocaleString()}</div>
        <div class="card-sub">${health.topics.length} topic${health.topics.length === 1 ? '' : 's'} · ${health.contexts} context entr${health.contexts === 1 ? 'y' : 'ies'}</div>
      </div>
      <div class="card">
        <div class="card-label">Recalls this month</div>
        <div class="card-value${overLimit ? ' over' : ''}">${health.totalRecalls.toLocaleString()}${monthly ? `<span class="of"> / ${health.recallLimit.toLocaleString()}</span>` : ''}</div>
        ${monthly ? meter(recallPct, recallPct >= 90) : ''}
        <div class="card-sub">${monthly
          ? (overLimit ? 'monthly limit reached' : `${recallPct.toFixed(0)}% of the ${esc(health.tier)} monthly limit`)
          : 'unlimited plan'}</div>
      </div>
      ${health.memoryLimitBytes > 0 ? `
      <div class="card">
        <div class="card-label">Storage</div>
        <div class="card-value">${usedMB}<span class="of"> / ${limitMB} MB</span></div>
        ${meter(health.memoryUsedPct, health.memoryUsedPct >= 90)}
        <div class="card-sub">${health.memoryUsedPct.toFixed(1)}% used</div>
      </div>` : ''}
    </div>`;

  const metaLine = `<p class="meta">${statusLabel} · Tier <strong>${esc(health.tier)}</strong>${
    health.lastSession ? ` · Last session: <em>${esc(health.lastSession.slice(0, 110))}${health.lastSession.length > 110 ? '…' : ''}</em>` : ''}</p>`;

  // ── Reuse facts — only measured numbers here (time to first payoff).
  // No money and no time-saved estimate: neither survives a skeptical question. ──
  let roiSection = '';
  if (health.insights) {
    const ins = health.insights;
    const rows: string[] = [];
    if (ins.ttfr_p50_sec > 0) {
      rows.push(`<tr><td>Time to first payoff</td><td><strong>${fmtDuration(ins.ttfr_p50_sec)}</strong></td><td class="hint">from Brain creation until a saved lesson was first reused</td></tr>`);
    }
    if (rows.length > 0) {
      roiSection = `<h2>⏱ First payoff</h2>
        <table>${rows.join('')}</table>`;
    }
  }

  // ── Team Brain — honest solo state. A solo Brain mathematically cannot have
  // cross-author reuse, so showing "0.0%" reads as failure when it isn't. ──
  const configuredAuthor = (vscode.workspace.getConfiguration('cachly').get<string>('authorName') ?? '').trim();
  let teamSection: string;
  if (health.teamAuthors.length >= 2) {
    const reusePct = health.insights?.reuse_pct ?? 0;
    const reuseLine = reusePct > 0
      ? `<p><strong>Knowledge reuse:</strong> ${reusePct.toFixed(1)}% of recalls reused a teammate's lesson</p>`
      : `<p class="hint">No cross-author recalls yet — this fills up once teammates recall each other's lessons.</p>`;
    teamSection = `<h2>👥 Team Brain <span class="count">(${health.teamAuthors.length} contributors)</span></h2>
      ${reuseLine}
      <p>${health.teamAuthors.map(a => `<code>${esc(a)}</code>`).join(' · ')}</p>
      ${!configuredAuthor ? `<p><button class="mini" data-cmd="setAuthor">Set your author name</button> <span class="hint">so your lessons are attributed to you</span></p>` : ''}`;
  } else {
    teamSection = `<h2>👥 Team Brain</h2>
      <p class="hint">Solo Brain — ${configuredAuthor
        ? `lessons are attributed to <code>${esc(configuredAuthor)}</code>`
        : 'lessons are currently unattributed'}. Cross-author metrics appear once a teammate uses this instance.</p>
      ${!configuredAuthor ? `<p><button class="mini" data-cmd="setAuthor">Set your author name</button></p>` : ''}
      <p class="hint">Invite a teammate: run <code>npx -y @cachly-dev/mcp-server@latest invite &lt;email&gt;</code> — once they accept, their AI knows everything this Brain knows.</p>`;
  }

  const crystalSection = health.crystal
    ? `<h2>💎 Memory Crystal</h2><blockquote>${esc(health.crystal.summary)}</blockquote><p class="hint">Generated ${esc(health.crystal.created_at)} · ${health.crystal.patterns_hit} patterns</p>`
    : '';

  // Ambient recall: die eingespielten Token werden offen gezeigt (gemessen).
  const ambientInjectedTotal = extensionContext?.globalState.get<number>(AMBIENT_INJECTED_KEY, 0) ?? 0;
  const ambientInjectionsTotal = extensionContext?.globalState.get<number>(AMBIENT_INJECTIONS_KEY, 0) ?? 0;
  const vorzeichen = (n: number) => `${n >= 0 ? '+' : '−'}${fmtTokens(Math.abs(n)).replace('~', '')}`;
  // GROW-024: the real account is the ledger the hooks write (lib/konto.ts),
  // per Brain instance — the same numbers as `ambient-stats`, negative too.
  // No ledger line for this Brain yet: say so, never hide the section.
  const kontoInstanz = vscode.workspace.getConfiguration('cachly').get<string>('instanceId', '') || undefined;
  const konto = werteKontoAus(liesKontoDatei(kontoPfad()), kontoInstanz);
  const kontoRest = [
    ...(konto.ohneInstanz > 0 ? [`${konto.ohneInstanz} older entries without an instance`] : []),
    ...(konto.andereInstanzen > 0 ? [`entries of ${konto.andereInstanzen} other instance${konto.andereInstanzen === 1 ? '' : 's'}`] : []),
  ];
  const chatZeile = ambientInjectionsTotal > 0
    ? `<p class="hint">@cachly chat: ${ambientInjectionsTotal.toLocaleString()} lessons surfaced · ${fmtTokens(ambientInjectedTotal)} injected. This session: ${sessionInjections} surfaced · ~${sessionInjectedTokens} tok injected.</p>`
    : '';
  const ambientSection = `<h2>🔬 Ambient Recall — net token account</h2>
    ${konto.gemessen
      ? `<table>
         <tr><td>Turns recorded</td><td><strong>${konto.eintraege.toLocaleString()}</strong></td><td></td></tr>
         <tr><td>Tokens injected (cost)</td><td>${fmtTokens(konto.injected)}</td><td></td></tr>
         <tr><td>Tokens prevented</td><td>${fmtTokens(konto.prevented)}</td><td class="hint">agent-reported via ambient-credit</td></tr>
         <tr><td><strong>Net</strong></td><td><strong class="${konto.net >= 0 ? 'pos' : 'neg'}">${vorzeichen(konto.net)}</strong></td><td></td></tr>
       </table>
       <p class="hint">From ~/.cachly/ambient-ledger.jsonl${kontoInstanz ? ` for this Brain (${esc(kontoInstanz.slice(0, 8))}…)` : ''} — the same numbers as <code>npx -y @cachly-dev/mcp-server ambient-stats</code>. The cost is shown, not just the savings.${kontoRest.length ? ` Not counted: ${kontoRest.join(', ')}.` : ''}</p>`
      : `<p class="hint">Not measured yet: no entries for this Brain in ~/.cachly/ambient-ledger.jsonl. The hooks set up by <code>init</code> or <code>setup</code> write one line per briefing.${kontoRest.length ? ` On this computer: ${kontoRest.join(', ')}.` : ''}</p>`}
    ${chatZeile}`;

  // ── Lessons — searchable, copyable. data-lesson carries the lowercase
  // search key; the filter script in wrapHtml toggles row visibility. ──
  let lessonsSection: string;
  if (health.topLessons.length > 0) {
    const lessonRows = health.topLessons.map(l => {
      const icon = l.outcome === 'success' ? '✅' : l.outcome === 'failure' ? '❌' : '⚠️';
      const sev = l.severity === 'critical' ? '🔴 critical' : l.severity === 'major' ? '🟠 major' : '🟡 minor';
      const worked = esc(l.what_worked.slice(0, 90)) + (l.what_worked.length > 90 ? '…' : '');
      const date = l.ts ? new Date(l.ts).toLocaleDateString() : '—';
      const searchKey = esc(`${l.topic} ${l.what_worked} ${l.author ?? ''} ${l.severity ?? ''}`.toLowerCase());
      return `<tr data-lesson="${searchKey}">
        <td><code>${esc(l.topic)}</code></td><td>${icon}</td><td class="num">${l.recall_count}</td>
        <td>${sev}</td><td>${worked}</td><td>${l.author ? esc(l.author) : '<span class="hint">—</span>'}</td><td>${date}</td>
        <td><button class="mini" data-cmd="copy" data-text="${esc(l.what_worked)}" title="Copy full lesson text">⧉</button></td>
      </tr>`;
    }).join('');
    lessonsSection = `
      <h2>🏆 Lessons <span class="count">(top ${health.topLessons.length} of ${health.lessons})</span></h2>
      <input id="lesson-filter" type="text" placeholder="Filter lessons — topic, text, author, severity…" />
      <table class="lessons">
        <tr><th>Topic</th><th></th><th>Recalls</th><th>Severity</th><th>What worked</th><th>Author</th><th>Learned</th><th></th></tr>
        ${lessonRows}
      </table>
      <p id="filter-empty" class="hint" style="display:none">No lessons match your filter.</p>
      ${health.lessons > health.topLessons.length ? `<p class="hint">Showing the ${health.topLessons.length} most-recalled lessons. <button class="mini" data-cmd="showLessons">Browse all</button></p>` : ''}`;
  } else {
    lessonsSection = `<h2>🏆 Lessons</h2>
      <p class="hint">No lessons yet. Your AI saves one automatically after each fix (<code>learn_from_attempts</code> via MCP), or save one yourself:</p>
      <p><button data-cmd="saveLesson">＋ Save your first lesson</button></p>`;
  }

  const primer = `<details>
      <summary>💡 How this works</summary>
      <blockquote>
        <strong>Lessons:</strong> AI assistants call <code>learn_from_attempts</code> after fixing bugs; recalls happen when a saved lesson is actually reused (<code>recall_best_solution</code>, <code>smart_recall</code>, or <code>@cachly</code> chat) — passive IDE activity is never counted.
        <br/><br/>
        <strong>Ambient Learning:</strong> Cachly watches for repeated typing patterns and <em>asks</em> whether to save them as a Brain lesson — never saves automatically.
      </blockquote>
    </details>`;

  return `
    ${toolbar}
    <h1>🧠 Cachly Brain</h1>
    ${metaLine}
    ${banners.join('\n')}
    ${cards}
    ${roiSection}
    ${ambientSection}
    ${lessonsSection}
    ${teamSection}
    ${crystalSection}
    ${primer}
  `;
}

function buildLessonsHtml(health: BrainHealth, weg = ''): string {
  const rows = health.topLessons.map(l => {
    const icon = l.outcome === 'success' ? '✅' : l.outcome === 'failure' ? '❌' : '⚠️';
    const date = l.ts ? new Date(l.ts).toLocaleDateString() : 'unknown';
    const searchKey = esc(`${l.topic} ${l.what_worked} ${l.author ?? ''} ${l.severity ?? ''} ${l.projekt?.name ?? ''}`.toLowerCase());
    return `
      <div class="lesson" data-lesson="${searchKey}">
        <h2>${icon} <code>${esc(l.topic)}</code>
          <button class="mini" data-cmd="copy" data-text="${esc(l.what_worked)}" title="Copy lesson text">⧉ copy</button>
        </h2>
        <p class="hint">${esc(l.severity ?? 'minor')} · recalled ${l.recall_count} time${l.recall_count !== 1 ? 's' : ''} · learned ${date}${l.author ? ` · by ${esc(l.author)}` : ''}${l.projekt?.name ? ` · project ${esc(l.projekt.name)}` : ''}</p>
        <p>${esc(l.what_worked)}</p>
      </div>`;
  }).join('');

  const truncationNote = health.lessons > health.topLessons.length
    ? `<p class="hint">Showing the ${health.topLessons.length} most-recalled of ${health.lessons} lessons. The full archive is available via <code>brain_search</code> / <code>smart_recall</code> in your AI, or at cachly.dev.</p>`
    : '';

  return `
    <div class="toolbar">
      <button data-cmd="showHealth">🧠 Brain Health</button>
      <button data-cmd="refresh">⟳ Refresh</button>
      <button data-cmd="saveLesson">＋ Save lesson</button>
      <span class="updated">updated ${new Date().toLocaleTimeString()}</span>
    </div>
    <h1>📖 Lessons</h1>
    <p class="meta">${health.lessons} lessons · ${health.totalRecalls.toLocaleString()} recalls this month</p>
    ${weg ? `<p class="hint">In the hints for your files: ${esc(weg)}. This page shows all of them.</p>` : ''}
    <input id="lesson-filter" type="text" placeholder="Filter lessons: topic, text, author, severity, project" />
    ${rows}
    <p id="filter-empty" class="hint" style="display:none">No lessons match your filter.</p>
    ${truncationNote}
    <hr/>
    <blockquote>
      💡 Lessons are created when an AI assistant calls <code>learn_from_attempts()</code> via the Cachly MCP server,
      or when you save one manually via <em>＋ Save lesson</em>.
    </blockquote>
  `;
}

function wrapHtml(body: string): string {
  // Per-render nonce: the CSP only executes the inline script below — the
  // panel can never load or run remote code.
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>
    body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 16px 28px 28px; max-width: 960px; }
    h1 { font-size: 1.45em; margin: 10px 0 2px; }
    h2 { font-size: 1.05em; margin-top: 26px; border-bottom: 1px solid var(--vscode-panel-border); padding-bottom: 4px; }
    table { border-collapse: collapse; width: 100%; margin: 12px 0; }
    td, th { padding: 6px 12px; border: 1px solid var(--vscode-panel-border); text-align: left; vertical-align: top; }
    th { background: var(--vscode-editor-inactiveSelectionBackground); font-weight: 600; }
    tr:nth-child(even) td { background: var(--vscode-list-hoverBackground); }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    code { background: var(--vscode-textCodeBlock-background); padding: 1px 5px; border-radius: 3px; font-family: var(--vscode-editor-font-family); font-size: 0.9em; }
    ul { padding-left: 20px; }
    li { margin: 3px 0; }
    hr { border: none; border-top: 1px solid var(--vscode-panel-border); margin: 20px 0; }
    blockquote { border-left: 3px solid var(--vscode-activityBarBadge-background); padding: 8px 16px; color: var(--vscode-descriptionForeground); margin: 0; background: var(--vscode-textBlockQuote-background); }
    details { margin-top: 24px; }
    details summary { cursor: pointer; color: var(--vscode-descriptionForeground); }

    .hint { color: var(--vscode-descriptionForeground); font-size: 0.9em; }
    .meta { color: var(--vscode-descriptionForeground); margin-top: 0; }
    .count { font-weight: 400; color: var(--vscode-descriptionForeground); font-size: 0.85em; }
    .pos { color: var(--vscode-charts-green, #4ade80); }
    .neg { color: var(--vscode-charts-red, #f87171); }

    .toolbar { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; position: sticky; top: 0; background: var(--vscode-editor-background); padding: 6px 0; z-index: 2; }
    .toolbar .updated { margin-left: auto; color: var(--vscode-descriptionForeground); font-size: 0.85em; }
    button { background: var(--vscode-button-secondaryBackground, var(--vscode-button-background)); color: var(--vscode-button-secondaryForeground, var(--vscode-button-foreground)); border: 1px solid var(--vscode-panel-border); border-radius: 4px; padding: 4px 10px; cursor: pointer; font-family: inherit; font-size: 0.9em; }
    button:hover { background: var(--vscode-button-secondaryHoverBackground, var(--vscode-button-hoverBackground)); }
    button.mini { padding: 1px 7px; font-size: 0.85em; }

    .banner { margin: 10px 0; padding: 10px 14px; border-radius: 4px; border-left: 3px solid var(--vscode-panel-border); background: var(--vscode-textBlockQuote-background); }
    .banner.warn { border-left-color: var(--vscode-editorWarning-foreground, #fbbf24); }
    .banner.error { border-left-color: var(--vscode-editorError-foreground, #f87171); }
    .banner.info { border-left-color: var(--vscode-charts-blue, #60a5fa); }

    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; margin: 14px 0; }
    .card { border: 1px solid var(--vscode-panel-border); border-radius: 6px; padding: 12px 14px; background: var(--vscode-editorWidget-background, transparent); }
    .card-label { font-size: 0.8em; text-transform: uppercase; letter-spacing: 0.04em; color: var(--vscode-descriptionForeground); }
    .card-value { font-size: 1.6em; font-weight: 600; margin: 2px 0; font-variant-numeric: tabular-nums; }
    .card-value.over { color: var(--vscode-editorError-foreground, #f87171); }
    .card-value .of { font-size: 0.6em; font-weight: 400; color: var(--vscode-descriptionForeground); }
    .card-sub { font-size: 0.82em; color: var(--vscode-descriptionForeground); }
    .meter { height: 5px; border-radius: 3px; background: var(--vscode-editorWidget-border, rgba(128,128,128,.25)); margin: 6px 0 4px; overflow: hidden; }
    .meter span { display: block; height: 100%; background: var(--vscode-progressBar-background, #a78bfa); }
    .meter.danger span { background: var(--vscode-editorError-foreground, #f87171); }

    #lesson-filter { width: 100%; box-sizing: border-box; margin: 8px 0; padding: 6px 10px; border: 1px solid var(--vscode-input-border, var(--vscode-panel-border)); border-radius: 4px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); font-family: inherit; }
    #lesson-filter:focus { outline: 1px solid var(--vscode-focusBorder); }
    .lesson { margin-bottom: 18px; }
    .lesson h2 { border: none; margin: 0 0 2px; }
  </style>
</head>
<body>${body}
<script nonce="${nonce}">
  (function () {
    const vscodeApi = acquireVsCodeApi();
    document.addEventListener('click', function (e) {
      const el = e.target && e.target.closest ? e.target.closest('[data-cmd]') : null;
      if (!el) return;
      vscodeApi.postMessage({ cmd: el.getAttribute('data-cmd'), text: el.getAttribute('data-text') || undefined });
    });
    const filter = document.getElementById('lesson-filter');
    if (filter) {
      filter.addEventListener('input', function () {
        const q = filter.value.toLowerCase().trim();
        let visible = 0;
        document.querySelectorAll('[data-lesson]').forEach(function (row) {
          const show = !q || (row.getAttribute('data-lesson') || '').indexOf(q) !== -1;
          row.style.display = show ? '' : 'none';
          if (show) visible++;
        });
        const empty = document.getElementById('filter-empty');
        if (empty) empty.style.display = visible === 0 ? '' : 'none';
      });
    }
  })();
</script>
</body>
</html>`;
}

// ── MCP setup-detection nudge ─────────────────────────────────────────────────
// If the Brain is connected (apiKey set) but no MCP config found in workspace,
// the user's AI editor isn't actually using the Brain. Show a one-time nudge.

/** In dieser Sitzung lief oder laeuft eine Einrichtung. Sie schreibt die Dateien selbst und meldet es selbst. */
let einrichtungBegonnen = false;

async function checkMcpSetupAndNudge(context: vscode.ExtensionContext): Promise<void> {
  if (einrichtungBegonnen) return;
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  if (!isValidApiKey(apiKey)) return; // Brain not connected (or key malformed) — let auto-onboarding handle it
  if (serverAdresse(config).art === 'unbrauchbar') return; // der naechste Start holt es nach

  const nudgeShown = context.globalState.get<boolean>('mcpNudgeShown', false);
  if (nudgeShown) return;

  // Check all workspace folders for known MCP config files that ALREADY contain a cachly entry
  const mcpPaths = ['.mcp.json', '.cursor/mcp.json', '.windsurf/mcp.json', '.vscode/mcp.json', '.zed/settings.json'];
  const workspaceFolders = vscode.workspace.workspaceFolders ?? [];
  for (const folder of workspaceFolders) {
    for (const p of mcpPaths) {
      const uri = vscode.Uri.joinPath(folder.uri, p);
      try {
        const raw = await vscode.workspace.fs.readFile(uri);
        if (hatCachlyMcpEintrag(Buffer.from(raw).toString('utf8'))) {
          // Found a cachly entry — MCP is already wired, no nudge needed
          return;
        }
      } catch { /* file doesn't exist or unreadable */ }
    }
  }

  // No MCP config found — auto-write it for zero-friction setup
  const instanceId2 = config.get<string>('instanceId', '') || await getEffectiveInstanceId();
  const baseUrl2 = apiBaseUrl(config);
  if (instanceId2) {
    try {
      const copilot = await writeWorkspaceFiles(baseUrl2, apiKey, instanceId2);
      // Ohne (vertrauten) Ordner wurde nichts geschrieben. Die Marke wurde frueher
      // VOR dem Schreiben gesetzt — wer beim ersten Start keinen Ordner offen
      // hatte, bekam die KI-Dateien nie. Jetzt holt der naechste Start es nach.
      if (!nachholenErledigt(copilot)) return;
      meldeAnbindung(copilot, apiKey, instanceId2);
      await context.globalState.update('mcpNudgeShown', true);
      await zeigePanelHinweis(`🧠 cachly: MCP wired to your AI editor! ${anbindungsSatz(copilot)}`, {
        immer: true, mitLink: false, mitKnopf: !config.get<boolean>('quietMode', false) && !(await repoInsightsOffen),
      });
      return;
    } catch { /* non-fatal — fall through to nudge */ }
  }
  await context.globalState.update('mcpNudgeShown', true);
  void vscode.window.showInformationMessage(
    '🧠 cachly Brain is connected, but your AI editor isn\'t using it yet. Connect Claude Code, Cursor, or Windsurf in 30 seconds.',
    'Connect AI Editor',
    'Later',
  ).then(a => { if (a === 'Connect AI Editor') void vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev/setup-ai')); });
}

// ── Quick Recall for current file ─────────────────────────────────────────────
// Command: cachly.recallForFile
// Fetches lessons relevant to the currently open file and shows them in a panel.

// Proactive-briefing module state: debounce timer + per-session dedupe so a file
// is briefed at most once until its content meaningfully changes.
let briefingDebounce: ReturnType<typeof setTimeout> | undefined;
const briefedFiles = new Set<string>();

// Regeldatei-Wissen (Abhakliste 5.2): Takt, Entprellung, einmalige Meldung je Sitzung.
const REGELWISSEN_ABSTAND_MS = 3 * 60_000;
let regelwissenZuletzt = 0;
let regelwissenDebounce: ReturnType<typeof setTimeout> | undefined;
let regelwissenGemeldet = false;

/**
 * Holt den Wissensblock fuer die offenen Dateien und legt ihn in den Regeldateien
 * ab. Hoechstens alle 3 min; ein Fehler bleibt still, der naechste Dateiwechsel
 * versucht es wieder. Antwortet der Server (noch) nicht, bleibt alles, wie es ist.
 */
async function regelwissenAktualisieren(): Promise<void> {
  if (Date.now() - regelwissenZuletzt < REGELWISSEN_ABSTAND_MS) return;
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const wurzel = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!isValidApiKey(apiKey) || !instanceId || !wurzel) return;
  regelwissenZuletzt = Date.now();
  const dateien = (vscode.window.visibleTextEditors ?? [])
    .filter((e) => e.document.uri.scheme === 'file')
    .map((e) => vscode.workspace.asRelativePath(e.document.uri, false))
    .slice(0, 10);
  try {
    const res = await apiPost(`${apiBaseUrl(config)}/api/v1/instances/${instanceId}/regelwissen`, apiKey, {
      dateien,
    }) as { markdown?: unknown } | undefined;
    if (!res || typeof res.markdown !== 'string') return;
    // Fremde Lektionen landen hier in Regeldateien: ohne versteckte Zeichen und ohne Zugangsdaten.
    const ergebnis = schreibeRegelwissen(wurzel, saeubere(res.markdown));
    if (res.markdown.trim()) ergaenzeGitExclude(wurzel);
    if (!regelwissenGemeldet && Object.values(ergebnis).includes('geschrieben')) {
      regelwissenGemeldet = true;
      trackVSCodeEvent('vscode_regelwissen_geschrieben', { apiKey, instanceId });
    }
  } catch {
    // still — der naechste Dateiwechsel versucht es wieder
  }
}

let startwissenLaeuft = false;

/**
 * Liest die Git-Geschichte des Projekts in ein leeres Brain ein, mit dem Hook-Buendel
 * (lib/startwissen.ts). Hoechstens drei Versuche je Instanz. [vorgabe] kommt von einer
 * frischen Einrichtung: Die Instanz startet dann evtl. noch, das Buendel wartet selbst
 * auf sie. Ohne [vorgabe] (bestehende Installation) nur, wenn das Brain antwortet und
 * leer ist. Danach werden die Regeldateien gleich aufgefrischt. Jeder Fehler bleibt still.
 */
async function startwissenAnstossen(
  vorgabe?: { ordner: string; apiKey: string; instanceId: string; apiUrl: string },
): Promise<void> {
  if (startwissenLaeuft || !extensionContext || !vscode.workspace.isTrusted) return;
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = vorgabe?.apiKey ?? config.get<string>('apiKey', '');
  const instanceId = vorgabe?.instanceId ?? await getEffectiveInstanceId();
  const ordner = vorgabe?.ordner ?? vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!isValidApiKey(apiKey) || !instanceId || !ordner) return;
  if (!vorgabe && serverAdresse(config).art === 'unbrauchbar') return; // zaehlt sonst als Versuch
  const schluessel = startwissenSchluessel(instanceId);
  const versuche = extensionContext.globalState.get<number>(schluessel);
  if (!startwissenFaellig(versuche)) return;
  const buendel = buendelPfad();
  if (!fs.existsSync(buendel)) return;

  if (!vorgabe) {
    const h = await fetchBrainHealth().catch(() => undefined);
    if (!h || (h.status !== 'empty' && h.status !== 'healthy')) return; // spaeter noch einmal
    if (h.lessons > 0) {
      // Das Brain hat schon Wissen: nie wieder fragen.
      await extensionContext.globalState.update(schluessel, STARTWISSEN_VERSUCHE);
      return;
    }
  }

  startwissenLaeuft = true;
  await extensionContext.globalState.update(schluessel, (versuche ?? 0) + 1);
  const a = startwissenAufruf({
    execPath: process.execPath, buendel, ordner, apiUrl: vorgabe?.apiUrl ?? apiBaseUrl(config),
    apiKey, instanceId, env: process.env,
  });
  try {
    const kind = spawn(a.befehl, a.argumente, { env: a.env, stdio: 'ignore', windowsHide: true });
    // Hintergrundprozesse ueberleben sonst das Schliessen von VS Code.
    const frist = setTimeout(() => { try { kind.kill(); } catch { /* schon beendet */ } }, STARTWISSEN_FRIST_MS);
    const fertig = () => { clearTimeout(frist); startwissenLaeuft = false; };
    kind.on('error', fertig);
    kind.on('exit', (code) => {
      fertig();
      log(`start import finished (exit ${code})`);
      // Die Regeldateien sollen die neuen Lektionen gleich zeigen, nicht erst in 3 min.
      regelwissenZuletzt = 0;
      void regelwissenAktualisieren();
    });
  } catch {
    startwissenLaeuft = false;
  }
}

// Per-session dedupe by TOPIC, not just by file. Deduping only by file meant one
// lesson could pop up again for every new file it matched — the same warning
// dozens of times a day. A lesson gets one shot per session; the Brain panel
// still lists it, and "Not helpful" silences it for good.
const briefedTopics = new Set<string>();

// "Not helpful" suppressions, keyed by topic — persisted in globalState so a
// rejected lesson never comes back, across restarts. Keyed by topic rather than
// by file: a lesson that is noise is noise everywhere, and per-file keys meant
// the same warning kept reappearing on the next file it matched.
const BRIEFING_SUPPRESSED_KEY = 'cachly.briefingSuppressed';
const BRIEFING_SUPPRESSED_MAX = 300;

function briefingSuppressions(): Record<string, number> {
  return extensionContext?.globalState.get<Record<string, number>>(BRIEFING_SUPPRESSED_KEY, {}) ?? {};
}

async function suppressBriefing(topic: string): Promise<void> {
  if (!extensionContext) return;
  const all = briefingSuppressions();
  all[topic] = Date.now();
  const keys = Object.keys(all);
  if (keys.length > BRIEFING_SUPPRESSED_MAX) {
    keys.sort((a, b) => all[a] - all[b]);
    for (const k of keys.slice(0, keys.length - BRIEFING_SUPPRESSED_MAX)) delete all[k];
  }
  await extensionContext.globalState.update(BRIEFING_SUPPRESSED_KEY, all);
}

interface BriefingWarning {
  topic: string; confidence: number; severity: string; message: string; fix: string;
  risk?: number; outcome?: string; author?: string; learned_at?: string; matched_on?: string[];
}
interface BriefingResponse { risk_level?: string; warnings?: BriefingWarning[]; matched_lessons?: number }

/** = riskLevelFor in api/internal/handler/briefing_handler.go */
const risikoStufe = (risk = 0): string => (risk >= 0.75 ? 'high' : risk >= 0.5 ? 'medium' : 'low');

// Client-side fallback for the "why did this fire" line when the API doesn't
// send matched_on yet — mirrors the server matcher: whole words (≥3 chars,
// camelCase split) shared by the path and the topic.
function matchedPathTokens(relPath: string, topic: string): string[] {
  const words = (s: string) => new Set(
    s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
      .split(/[^a-z0-9]+/).filter(w => w.length >= 3),
  );
  const topicWords = words(topic);
  return [...words(relPath)].filter(w => topicWords.has(w)).slice(0, 5);
}

/**
 * Push a brain briefing for a just-opened file. Surfaces a warning only when the
 * Brain holds a medium/high-risk failure pattern for it — otherwise stays silent.
 */
async function proactiveBriefingForDocument(doc: vscode.TextDocument): Promise<void> {
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const baseUrl = apiBaseUrl(config);
  if (!isValidApiKey(apiKey) || !instanceId) return;

  // Dedupe: only brief a given file once per session.
  const fileKey = doc.uri.toString();
  if (briefedFiles.has(fileKey)) return;
  briefedFiles.add(fileKey);

  // Use a workspace-relative path as the briefing context — richer signal than basename.
  const relPath = vscode.workspace.asRelativePath(doc.uri, false);

  try {
    const res = await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/briefing`, apiKey, {
      event_type: 'file_open',
      context: relPath,
    }) as BriefingResponse | undefined;

    const suppressed = briefingSuppressions();
    // Die Antwort nennt kein Projekt. Den Stempel hat dieselbe Lektion in der Liste der Statusleiste, sofern sie dort steht.
    const bekannt = new Map((lastHealth?.topLessons ?? []).map((l) => [l.topic, l]));
    const { hier: warnings, woanders } = trenneFuer((res?.warnings ?? []).filter(w =>
      // `${relPath}::${topic}` is the pre-0.12.1 per-file key — still honoured.
      !suppressed[w.topic] && !suppressed[`${relPath}::${w.topic}`] && !briefedTopics.has(w.topic),
    ).map((w) => {
      const { tags, file_paths, projekt } = bekannt.get(w.topic) ?? {};
      return { ...w, tags, file_paths, projekt };
    }), { datei: doc.uri.fsPath });
    if (woanders.size) log(`briefing for ${relPath}: ${ausgeblendet(woanders)}`);
    // Die Stufe gilt der gefaehrlichsten Lektion. Ist die ausgeblendet, zaehlt die gefaehrlichste, die bleibt.
    const risk = woanders.size ? risikoStufe(warnings[0]?.risk) : (res?.risk_level ?? 'low').toLowerCase();
    if ((risk !== 'medium' && risk !== 'high') || warnings.length === 0) return;

    const top = warnings[0];
    briefedTopics.add(top.topic);
    const icon = risk === 'high' ? '🛑' : '⚠️';

    // Out of interruption budget: still surface it, just quietly. The lesson
    // stays in the Brain panel and the CodeLens for this file.
    if (!claimInterrupt()) {
      vscode.window.setStatusBarMessage(
        `$(brain) cachly: ${warnings.length} Brain warning(s) for ${path.basename(relPath)} — open the Brain panel`,
        8000,
      );
      return;
    }
    // Show what the hint is based on, not just the claim: severity + confidence
    // in the toast, full provenance in the panel.
    const pct = Math.round((top.confidence ?? 0) * 100);
    const meta = [top.severity, pct > 0 ? `${pct}%` : ''].filter(Boolean).join(' · ');
    const more = warnings.length > 1 ? ` (+${warnings.length - 1} more)` : '';
    const label = `${icon} cachly${meta ? ` [${meta}]` : ''}: ${top.message || top.topic}${more}`;

    trackVSCodeEvent('vscode_briefing_shown', { apiKey, instanceId });
    const action = await vscode.window.showWarningMessage(ohneLinks(label), 'Show fix', 'Copy fix', 'Not helpful');
    if (action === 'Show fix') {
      trackVSCodeEvent('vscode_briefing_fix_opened', { apiKey, instanceId });
      const panel = vscode.window.createWebviewPanel(
        'cachlyBriefing',
        `${icon} Brain warning: ${path.basename(relPath)}`,
        vscode.ViewColumn.Beside,
        { enableScripts: false },
      );
      panel.webview.html = buildRecallHtml(relPath, warnings.map(w => ({
        topic: w.topic,
        what_worked: w.fix,
        outcome: w.outcome || 'failure',
        what_failed: w.message,
        confidence: w.confidence,
        severity: w.severity,
        author: w.author,
        learned_at: w.learned_at,
        matched_on: w.matched_on?.length ? w.matched_on : matchedPathTokens(relPath, w.topic),
      })), { matchedLessons: res?.matched_lessons, zeile: quittungsZeile(warnings, woanders) });
    } else if (action === 'Copy fix') {
      trackVSCodeEvent('vscode_briefing_fix_copied', { apiKey, instanceId });
      await vscode.env.clipboard.writeText(top.fix || top.message || top.topic);
      vscode.window.setStatusBarMessage('$(brain) cachly: fix copied to clipboard', 4000);
    } else if (action === 'Not helpful') {
      trackVSCodeEvent('vscode_briefing_not_helpful', { apiKey, instanceId });
      await suppressBriefing(top.topic);
      vscode.window.setStatusBarMessage(`$(brain) cachly: won't warn about "${top.topic}" again`, 5000);
    } else {
      trackVSCodeEvent('vscode_briefing_dismissed', { apiKey, instanceId });
    }
  } catch {
    // Proactive feature — never surface errors for it. Allow a retry later.
    briefedFiles.delete(fileKey);
  }
}

async function recallForFileCommand(): Promise<void> {
  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  const instanceId = await getEffectiveInstanceId();
  const baseUrl = apiBaseUrl(config);

  if (!apiKey || !instanceId) {
    const action = await vscode.window.showWarningMessage(
      '🧠 cachly: Brain not connected. Set up in 30 seconds.',
      'Connect Brain',
    );
    if (action === 'Connect Brain') void setupAICommand();
    return;
  }
  // Guard against a malformed key that passes the truthy check but would 401 at the API.
  if (!isValidApiKey(apiKey)) return;
  if (adresseUnbrauchbar()) return;

  const editor = vscode.window.activeTextEditor;
  const fileName = editor ? path.basename(editor.document.fileName) : '';
  const query = fileName || 'current file';

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: ohneLinks(`🧠 Recalling lessons for ${query}…`), cancellable: false },
    async () => {
      try {
        const res = await apiPost(`${baseUrl}/api/v1/instances/${instanceId}/recall`, apiKey, {
          source: 'vscode-file-recall',
          query,
          limit: 10,
        }) as RecallAntwort;

        // The /recall endpoint returns `top_lessons` (not `lessons`); keep `lessons`
        // as a fallback in case the API shape changes.
        const { hier: lessons, woanders } = trenneFuer(res?.top_lessons ?? res?.lessons ?? [], { frage: query });

        if (lessons.length === 0 && woanders.size === 0) {
          void vscode.window.showInformationMessage(ohneLinks(`🧠 No lessons found for "${query}" yet. Use cachly.saveLesson to add some!`));
          return;
        }

        // Echter Recall mit Treffern: Trichter-Meldung, Pfad der Erweiterung selbst.
        meldeRecallTreffer('extension_native_recall', lessons.length, instanceId);

        // Show results in a webview panel
        const panel = vscode.window.createWebviewPanel(
          'cachlyRecall',
          `🧠 Brain Recall: ${query}`,
          vscode.ViewColumn.Beside,
          { enableScripts: false },
        );
        panel.webview.html = buildRecallHtml(query, lessons, {
          zeile: quittungsZeile(lessons, woanders) || (woanders.size ? `No lessons of this project · ${ausgeblendet(woanders)}` : ''), woanders,
        });
        void updateStatusBar(true);
      } catch (e) {
        void vscode.window.showErrorMessage(saeubere(`🧠 cachly: recall failed — ${(e as Error).message}`));
      }
    },
  );
}

// One "lesson card" shape for every surface that renders a lesson (briefing
// panel, file recall, CLS review) — provenance and confidence render whenever
// the caller has them, so no surface silently drops trust signals again.
interface RecallLesson {
  topic: string; what_worked: string; outcome: string;
  what_failed?: string; confidence?: number; severity?: string;
  author?: string; learned_at?: string; matched_on?: string[];
}

interface RecallAngaben {
  matchedLessons?: number;
  /** Die Zeile unter der Ueberschrift, sonst "N lessons found". */
  zeile?: string;
  /** Lektionen anderer Projekte: Sie stehen zugeklappt darunter. */
  woanders?: ReadonlyMap<string, RecallLesson[]>;
}

function buildRecallHtml(query: string, lessons: RecallLesson[], opts?: RecallAngaben): string {
  const fmtDate = (iso?: string): string => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  };
  const karte = (l: RecallLesson) => {
    const pct = typeof l.confidence === 'number' && l.confidence > 0 ? `${Math.round(l.confidence * 100)}%` : '';
    const badges = [
      `<span class="outcome ${escapeHtml(l.outcome)}">${escapeHtml(l.outcome)}</span>`,
      l.severity ? `<span class="badge">${escapeHtml(l.severity)}</span>` : '',
      pct ? `<span class="badge" title="Brain confidence in this lesson">${pct} confidence</span>` : '',
    ].filter(Boolean).join(' ');
    const why = l.matched_on?.length
      ? `<div class="why">Triggered because <code>${escapeHtml(query)}</code> matches: ${l.matched_on.map(t => `<code>${escapeHtml(t)}</code>`).join(', ')}</div>`
      : '';
    const problem = l.what_failed
      ? `<div class="section"><span class="label">Problem</span> ${escapeHtml(l.what_failed)}</div>`
      : '';
    const fix = l.what_worked
      ? `<div class="section"><span class="label">Fix</span> ${escapeHtml(l.what_worked)}</div>`
      : '';
    const provParts = [fmtDate(l.learned_at) ? `learned ${fmtDate(l.learned_at)}` : '', l.author ? `by ${escapeHtml(l.author)}` : ''].filter(Boolean);
    const prov = provParts.length ? `<div class="prov">${provParts.join(' · ')}</div>` : '';
    return `
    <div class="lesson">
      <div class="topic">${escapeHtml(l.topic)} ${badges}</div>
      ${why}
      ${problem}
      ${fix}
      ${prov}
    </div>`;
  };
  const rows = lessons.map(karte).join('');
  const andere = [...(opts?.woanders?.values() ?? [])].flat();
  const andereRows = andere.length
    ? `<details><summary>Show lessons of other projects. They may not hold here.</summary>${andere.map(karte).join('')}</details>`
    : '';
  const matchedNote = opts?.matchedLessons && opts.matchedLessons > lessons.length
    ? ` · top ${lessons.length} of ${opts.matchedLessons} matched lessons`
    : '';
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  body { font-family: var(--vscode-font-family); font-size: 13px; padding: 16px; background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); }
  h2 { font-size: 15px; margin-bottom: 12px; }
  .lesson { border: 1px solid var(--vscode-panel-border); border-radius: 6px; padding: 10px 12px; margin-bottom: 8px; }
  .topic { font-family: monospace; font-size: 12px; color: var(--vscode-textLink-foreground); margin-bottom: 4px; }
  .section { font-size: 13px; line-height: 1.5; margin-top: 4px; }
  .label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; color: var(--vscode-descriptionForeground); margin-right: 4px; }
  .why { font-size: 11px; color: var(--vscode-descriptionForeground); margin: 2px 0 4px; }
  .why code { font-size: 11px; }
  .prov { font-size: 11px; color: var(--vscode-descriptionForeground); margin-top: 6px; }
  .badge { font-size: 10px; padding: 1px 6px; border-radius: 9px; margin-left: 6px; background: var(--vscode-badge-background); color: var(--vscode-badge-foreground); }
  .outcome { font-size: 10px; padding: 1px 6px; border-radius: 9px; margin-left: 6px; }
  .outcome.success { background: #1a3a1a; color: #4ec94e; }
  .outcome.failure { background: #3a1a1a; color: #e06c6c; }
  .outcome.partial { background: #3a2a0a; color: #e0c06c; }
  details { margin-top: 16px; }
  summary { cursor: pointer; color: var(--vscode-descriptionForeground); margin-bottom: 8px; }
</style>
</head>
<body>
<h2>🧠 Brain recall: <code>${escapeHtml(query)}</code></h2>
<p style="color: var(--vscode-descriptionForeground); margin-bottom: 16px;">${opts?.zeile ? escapeHtml(opts.zeile) : `${lessons.length} lesson${lessons.length === 1 ? '' : 's'} found`}${matchedNote}</p>
${rows}
${andereRows}
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Session-summary notification ──────────────────────────────────────────────
// Shows "Your Brain learned X new lessons this session" when VS Code closes,
// but only if the session was long enough and new lessons were actually saved.

async function showSessionSummary(): Promise<void> {
  const sessionMinutes = (Date.now() - sessionActivatedAt) / 60_000;
  if (sessionMinutes < 5) return; // don't show for very short sessions

  const config = vscode.workspace.getConfiguration('cachly');
  const apiKey = config.get<string>('apiKey', '');
  if (!apiKey) return;

  try {
    const health = await fetchBrainHealth();
    if (!health) return;
    const newLessons = Math.max(0, health.lessons - sessionLessonsAtActivation);
    if (newLessons === 0) return;

    void vscode.window.showInformationMessage(
      `🧠 cachly: Your Brain learned ${newLessons} new lesson${newLessons === 1 ? '' : 's'} this session. Total: ${health.lessons} lessons.`,
      'View Brain',
    ).then((action) => {
      if (action === 'View Brain') void vscode.commands.executeCommand('cachly.showBrainHealth');
    });
  } catch { /* non-critical */ }
}

export function deactivate() {
  if (refreshTimer) clearInterval(refreshTimer);
  stopPostfachHinweis();
  if (syncTimer) clearInterval(syncTimer);
  if (ambientDebounce) clearTimeout(ambientDebounce);
  nativeMcpHandle?.dispose();
  ruleAuditCollection?.dispose();
  brainPanel?.dispose();
}

// ── Wave 1 + Wave 2 + Wave 3: Activity Bar Sidebar, Native MCP Provider & Offline Rule Scanner ──

let nativeMcpHandle: RegisteredMcpProvider | undefined;
/** Nur in Cursor gesetzt (lib/cursorMcp.ts). */
let cursorAnbindung: CursorAnbindung | undefined;
let windsurfStand: WindsurfErgebnis | undefined;
/** Zuletzt hat die API das Speichern mit 402 abgelehnt (Zugang abgelaufen). */
let schreibenGesperrt = false;
let ruleAuditCollection: vscode.DiagnosticCollection | undefined;
let sidebarRefreshListeners: Array<() => void> = [];
const ruleFindingsByUri = new Map<string, RuleAuditFinding[]>();

function refreshSidebars(): void {
  for (const fn of sidebarRefreshListeners) {
    try { fn(); } catch { /* best-effort */ }
  }
}

function toSidebarLessons(health: BrainHealth | null): SidebarLesson[] {
  if (!health) return [];
  return health.topLessons.map((l) => ({
    topic: l.topic,
    outcome: l.outcome,
    recallCount: l.recall_count,
    severity: l.severity,
    whatWorked: l.what_worked,
    author: l.author,
    ts: l.ts,
    tags: l.tags,
    file_paths: l.file_paths,
    projekt: l.projekt,
  }));
}

function createSimpleTreeProvider(getNodes: () => Promise<SidebarNode[]> | SidebarNode[]): vscode.TreeDataProvider<SidebarNode> | null {
  if (typeof vscode.EventEmitter !== 'function' || typeof vscode.TreeItem !== 'function') return null;
  const emitter = new vscode.EventEmitter<SidebarNode | undefined | void>();
  sidebarRefreshListeners.push(() => emitter.fire());

  const iconMap: Record<NonNullable<SidebarNode['icon']>, string> = {
    error: 'error',
    warning: 'warning',
    pass: 'pass',
    book: 'book',
    sparkle: 'sparkle',
    plug: 'plug',
    git: 'git-commit',
    people: 'organization',
    shield: 'shield',
    pulse: 'pulse',
    circle: 'circle-outline',
    sync: 'sync~spin',
  };

  return {
    onDidChangeTreeData: emitter.event,
    getTreeItem: (el: SidebarNode) => {
      const item = new vscode.TreeItem(el.label, vscode.TreeItemCollapsibleState.None);
      if (el.description) item.description = el.description;
      if (el.tooltip) item.tooltip = el.tooltip;
      if (el.commandId) {
        item.command = { command: el.commandId, title: el.label, arguments: el.commandArgs };
      }
      if (el.icon && typeof vscode.ThemeIcon === 'function') {
        item.iconPath = new vscode.ThemeIcon(iconMap[el.icon] ?? 'circle-outline');
      }
      return item;
    },
    getChildren: () => getNodes(),
  };
}

// ── "Cachly · Project Memory": drei Stufen bis zum ersten echten Treffer ─────────
// Die Logik steht rein in lib/projektSpeicher.ts. Hier nur Anbindung an VS Code.

let projektSpeicherStand: ProjektSpeicherStand | undefined;
let projektSpeicherLaeuft: Promise<ProjektSpeicherStand | undefined> | undefined;
let projektSpeicherNeuZeichnen: (() => void) | undefined;
let projektSpeicherAutoGelaufen = false;
let recallMelder: ReturnType<typeof erzeugeRecallMelder> | undefined;

/** Der Melder fuer workspace_detected/first_recall_success (einmal je Aktivierung erzeugt). */
function holeRecallMelder(): ReturnType<typeof erzeugeRecallMelder> | undefined {
  const ctx = extensionContext;
  if (!ctx) return undefined;
  recallMelder ??= erzeugeRecallMelder({
    lies: (name, vorgabe) => ctx.globalState.get(name, vorgabe),
    schreibe: (name, wert) => ctx.globalState.update(name, wert),
    sende: (event, grund) => {
      const cfg = vscode.workspace.getConfiguration('cachly');
      return trackVSCodeEvent(event, {
        apiKey: cfg.get<string>('apiKey', ''),
        instanceId: lastResolvedInstanceId,
        reason: grund,
      });
    },
  });
  return recallMelder;
}

/** Das aktive Projekt: erster Ordner und Git-Wurzel der aktiven Datei (sonst des Ordners). */
async function aktivesProjekt(): Promise<ProjektInfo> {
  const ordner = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const aktiv = vscode.window.activeTextEditor?.document.uri;
  const start = aktiv && aktiv.scheme === 'file' ? aktiv.fsPath : ordner;
  const gitWurzel = start ? await findGitRoot(start).catch(() => undefined) : undefined;
  return { ordner, gitWurzel };
}

/**
 * Meldet einen ECHTEN Recall mit Treffern (lib/projektSpeicher.ts). Ein leerer Recall
 * (treffer 0) meldet nichts. Wirft nie und blockiert nichts.
 */
function meldeRecallTreffer(pfad: RecallPfad, treffer: number, instanceId: string): void {
  if (!(treffer > 0)) return;
  const melder = holeRecallMelder();
  if (!melder) return;
  void aktivesProjekt()
    .then((p) => melder({ pfad, treffer, arbeitsbereich: arbeitsbereichSchluessel(p, instanceId) }))
    .then((gesendet) => { if (gesendet.length) log('project memory telemetry', gesendet.join(', '), pfad); })
    .catch(() => undefined);
}

/** Ist der KI-Agent dieses Programms an das Brain angebunden? */
function agentIstAngebunden(p: ProjektInfo): boolean {
  if (nativeMcpHandle?.registered || cursorAnbindung) return true;
  if (windsurfStand === 'geschrieben' || windsurfStand === 'schon-da') return true;
  const wurzeln = [...new Set([p.gitWurzel, p.ordner].filter((x): x is string => Boolean(x)))];
  return wurzeln.some((w) => ['.vscode/mcp.json', '.mcp.json', '.cursor/mcp.json'].some((datei) => {
    try { return hatCachlyMcpEintrag(fs.readFileSync(path.join(w, datei), 'utf8')); } catch { return false; }
  }));
}

/** Prueft die drei Stufen (mit echtem Test-Recall) und zeichnet die Ansicht neu. */
async function pruefeProjektSpeicherJetzt(): Promise<ProjektSpeicherStand | undefined> {
  if (projektSpeicherLaeuft) return projektSpeicherLaeuft;
  projektSpeicherLaeuft = (async () => {
    projektSpeicherNeuZeichnen?.();
    try {
      const cfg = vscode.workspace.getConfiguration('cachly');
      const apiKey = cfg.get<string>('apiKey', '').trim();
      const instanceId = await getEffectiveInstanceId();
      const projekt = await aktivesProjekt();
      const datei = vscode.window.activeTextEditor?.document.fileName;
      const server = serverAdresse(cfg);
      const stand = server.art === 'unbrauchbar' ? STAND_OHNE_ADRESSE : await pruefeProjektSpeicher({
        baseUrl: server.url,
        apiKey,
        instanceId,
        projekt,
        agentAngebunden: agentIstAngebunden(projekt),
        schluesselGueltig: isValidApiKey,
        hole: apiGet,
        sende: apiPost,
        abweisungAus: hilfeZuFehler,
        zusatzAnfrage: datei ? path.basename(datei) : undefined,
        trenne: (lektionen, frage) => trenneFuer(lektionen, { frage }),
      });
      projektSpeicherStand = stand;
      log('project memory', stand.konto.art, stand.projekt.art, stand.recall.art);
      if (stand.recall.art === 'treffer') {
        meldeRecallTreffer('extension_native_recall', stand.recall.treffer.length, instanceId);
        void updateStatusBar(true);
      }
      return stand;
    } catch (e) {
      log('project memory check failed', (e as Error).message);
      return projektSpeicherStand;
    } finally {
      projektSpeicherLaeuft = undefined;
      projektSpeicherNeuZeichnen?.();
    }
  })();
  return projektSpeicherLaeuft;
}

/**
 * "Repair connection": der EINE Knopf. Fuehrt die Reparatur fuer die erste rote Stufe
 * aus und prueft danach erneut. Kein manuelles Debuggen.
 */
async function repariereProjektSpeicher(): Promise<void> {
  if (adresseUnbrauchbar()) return;
  const stand = projektSpeicherStand ?? await pruefeProjektSpeicherJetzt();
  const reparatur = stand ? reparaturFuer(stand) : 'erneut';
  log('project memory repair', reparatur ?? 'none');
  const cfg = vscode.workspace.getConfiguration('cachly');
  const baseUrl = apiBaseUrl(cfg);
  const apiKey = cfg.get<string>('apiKey', '').trim();
  try {
    switch (reparatur) {
      case 'anmelden':
        await setupAICommand(apiKey ? { neuAnmelden: true } : undefined);
        break;
      case 'kennung': {
        const aktuelle = await getEffectiveInstanceId();
        const imHeim = await liesHeimKennung(apiKey);
        if (imHeim && imHeim !== aktuelle && isValidInstanceId(imHeim)) {
          await ersetzeGespeicherteInstanz(baseUrl, apiKey, aktuelle, imHeim);
        } else {
          await setupAICommand({ neuAnmelden: true });
        }
        break;
      }
      case 'ordner':
        await vscode.commands.executeCommand('workbench.action.files.openFolder');
        return; // VS Code laedt das Fenster neu; die Pruefung laeuft dort.
      case 'mcp': {
        const instanceId = await getEffectiveInstanceId();
        const copilot = await writeWorkspaceFiles(baseUrl, apiKey, instanceId).catch(() => undefined);
        meldeAnbindung(copilot, apiKey, instanceId);
        nativeMcpHandle?.refresh();
        cursorAnbindung?.refresh();
        break;
      }
      default:
        break;
    }
  } catch (e) {
    log('project memory repair failed', (e as Error).message);
  }
  projektSpeicherStand = undefined;
  const neu = await pruefeProjektSpeicherJetzt();
  const rest = neu ? reparaturFuer(neu) : 'erneut';
  if (rest) {
    const wahl = await vscode.window.showWarningMessage(
      '🧠 cachly: the connection is still not complete. The logs show the last step.',
      'Show logs',
    );
    if (wahl === 'Show logs') getOutputChannel().show(true);
  } else {
    vscode.window.setStatusBarMessage('$(pass) cachly: project memory connected.', 5000);
  }
  updateStatusBar();
}

/** "Use in agent context": oeffnet den Chat mit den Treffern (gesendet wird nichts). */
async function uebernehmeInAgentKontext(index?: unknown): Promise<void> {
  const r = projektSpeicherStand?.recall;
  if (!r || r.art !== 'treffer') {
    void vscode.commands.executeCommand(PROJEKT_SPEICHER_BEFEHL.pruefen);
    return;
  }
  const auswahl = typeof index === 'number' && r.treffer[index] ? [r.treffer[index]] : r.treffer;
  const text = agentKontextText(auswahl, r.anfrage);
  await oeffneImChat(text, {
    alleBefehle: () => vscode.commands.getCommands(true),
    fuehreAus: (befehl, ...args) => vscode.commands.executeCommand(befehl, ...args),
    schreibeZwischenablage: (t) => vscode.env.clipboard.writeText(t),
    statusHinweis: (t, ms) => { vscode.window.setStatusBarMessage(t, ms); },
  });
  recordAmbientInjection(estimateTokens(text), auswahl.length);
}

/**
 * Die Ansicht registrieren. Der echte Test-Recall laeuft von selbst nur, solange diese
 * Installation noch nie einen Treffer hatte, und dann hoechstens einmal je Sitzung,
 * wenn die Ansicht sichtbar wird. Danach nur auf Klick: die Erweiterung ruft /recall
 * nie als Herzschlag (siehe showStartupBriefing).
 */
function registriereProjektSpeicherAnsicht(context: vscode.ExtensionContext): void {
  const provider = createSimpleTreeProvider(() =>
    bauProjektSpeicherKnoten(projektSpeicherStand, Boolean(projektSpeicherLaeuft) && !projektSpeicherStand));
  if (!provider) return;
  projektSpeicherNeuZeichnen = sidebarRefreshListeners[sidebarRefreshListeners.length - 1];
  const autoPruefen = () => {
    if (projektSpeicherAutoGelaufen || projektSpeicherStand) return;
    if (context.globalState.get<boolean>(ERSTER_RECALL_MERKER, false)) return;
    projektSpeicherAutoGelaufen = true;
    void pruefeProjektSpeicherJetzt();
  };
  if (typeof vscode.window.createTreeView === 'function') {
    const ansicht = vscode.window.createTreeView('cachly.projectMemoryView', { treeDataProvider: provider });
    context.subscriptions.push(ansicht);
    if (ansicht.visible) autoPruefen();
    context.subscriptions.push(ansicht.onDidChangeVisibility((e) => { if (e.visible) autoPruefen(); }));
  } else {
    context.subscriptions.push(vscode.window.registerTreeDataProvider('cachly.projectMemoryView', provider));
  }
}

function initSidebarAndNativeMcp(context: vscode.ExtensionContext): void {
  sidebarRefreshListeners = [];

  try { registriereProjektSpeicherAnsicht(context); } catch { /* test mock without tree view API */ }

  try {
    if (typeof vscode.window.registerTreeDataProvider === 'function') {
      const fileProvider = createSimpleTreeProvider(async () => {
        const editor = vscode.window.activeTextEditor;
        const doc = editor?.document;
        const rel = doc ? vscode.workspace.asRelativePath(doc.uri, false) : undefined;
        const auditCount = doc ? (ruleFindingsByUri.get(doc.uri.toString())?.length ?? 0) : 0;
        const health = await fetchBrainHealth().catch(() => null);
        return buildFileSidebarNodes(rel, toSidebarLessons(health), auditCount, (treffer) => trenneFuer(treffer, {}, health ?? undefined));
      });
      const teamProvider = createSimpleTreeProvider(async () => {
        const cfg = vscode.workspace.getConfiguration('cachly');
        const connected = Boolean(cfg.get<string>('apiKey', '').trim());
        const health = connected ? await fetchBrainHealth().catch(() => null) : null;
        return buildTeamBrainNodes(connected, toSidebarLessons(health), health?.lessons ?? 0);
      });
      const actionsProvider = createSimpleTreeProvider(() => {
        const cfg = vscode.workspace.getConfiguration('cachly');
        const connected = Boolean(cfg.get<string>('apiKey', '').trim());
        const instanceId = cfg.get<string>('instanceId', '').trim() || lastResolvedInstanceId;
        return buildQuickActionNodes(connected, instanceId);
      });

      if (fileProvider) {
        context.subscriptions.push(vscode.window.registerTreeDataProvider('cachly.fileLessonsView', fileProvider));
      }
      if (teamProvider) {
        context.subscriptions.push(vscode.window.registerTreeDataProvider('cachly.teamLessonsView', teamProvider));
      }
      if (actionsProvider) {
        context.subscriptions.push(vscode.window.registerTreeDataProvider('cachly.quickActionsView', actionsProvider));
      }
      if (typeof vscode.window.onDidChangeActiveTextEditor === 'function') {
        context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(() => refreshSidebars()));
      }
    }
  } catch { /* test mock without tree view API */ }

  // Native VS Code MCP Server Definition Provider (VS Code 1.99+ Copilot Agent Mode)
  const cfg = vscode.workspace.getConfiguration('cachly');
  cursorAnbindung = undefined;
  windsurfStand = undefined;
  if (cfg.get<boolean>('remoteMcpProvider', true)) {
    const serverSpec = (): McpSpec | null => {
      const c = vscode.workspace.getConfiguration('cachly');
      const id = c.get<string>('instanceId', '').trim() || lastResolvedInstanceId;
      const key = c.get<string>('apiKey', '');
      const spec = buildMcpSpec(key, id, extensionVersion, serverAdresse(c));
      // Der lokale Server liest den Schluessel im Heimordner. Dort muss er liegen, bevor er startet.
      if (spec && istLokal(spec)) void schluesselInsHeim(key, id);
      return spec;
    };
    // Cursor verwirft vscode.lm.registerMcpServerDefinitionProvider mit einer
    // Warnung und hat dafuer eine eigene Schnittstelle (lib/cursorMcp.ts).
    const cursor = erzeugeCursorAnbindung(vscode, serverSpec, hatEigenenCursorEintrag);
    if (cursor.verfuegbar) {
      cursorAnbindung = cursor;
      cursor.refresh();
      context.subscriptions.push(cursor);
      log('Cursor MCP', cursor.zustand());
    } else {
      nativeMcpHandle = registerNativeMcpProvider(vscode, () => {
        const spec = serverSpec();
        // Eigener Server: Copilot liest den lokalen Server oft schon aus der Projektdatei. Kein zweiter Prozess.
        return spec && istLokal(spec) && copilotLiestProjektdatei() ? null : spec;
      });
      if (nativeMcpHandle.registered) {
        log('Native VS Code MCP Server Definition Provider registered');
        context.subscriptions.push(nativeMcpHandle);
      }
    }
  }
}

/** Steht der cachly-Server schon in einer Datei, die Copilot in diesem Fenster liest? */
function copilotLiestProjektdatei(): boolean {
  const lies = (datei: string): string | undefined => {
    try { return fs.readFileSync(datei, 'utf8'); } catch { return undefined; }
  };
  return (vscode.workspace.workspaceFolders ?? []).some(({ uri }) =>
    hatCachlyEintrag(lies(path.join(uri.fsPath, '.vscode', 'mcp.json')))
    || (liestWurzelMcpJson(vscode.version) && hatCachlyMcpEintrag(lies(path.join(uri.fsPath, '.mcp.json')))));
}

function scanDocumentForRuleAudit(doc: vscode.TextDocument): RuleAuditFinding[] {
  if (!ruleAuditCollection) return [];
  const cfg = vscode.workspace.getConfiguration('cachly');
  if (!cfg.get<boolean>('ruleAudit', true)) {
    ruleAuditCollection.delete(doc.uri);
    ruleFindingsByUri.delete(doc.uri.toString());
    return [];
  }
  if (!isAiRuleFile(doc.uri.fsPath || doc.fileName)) {
    return [];
  }
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const findings = scanRuleFileText(doc.getText(), {
    fileExists: root ? (rel) => fs.existsSync(path.join(root, rel)) : undefined,
    relativePath: vscode.workspace.asRelativePath(doc.uri, false),
  });
  ruleFindingsByUri.set(doc.uri.toString(), findings);

  const diags: vscode.Diagnostic[] = findings.map((f) => {
    const range = new vscode.Range(f.line, f.column, f.line, Math.max(f.column + 1, f.endColumn));
    const sev = f.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
    const d = new vscode.Diagnostic(range, `[${f.ruleId}] ${f.message}`, sev);
    d.source = 'Cachly Rule Audit (offline)';
    d.code = f.ruleId;
    return d;
  });
  ruleAuditCollection.set(doc.uri, diags);
  refreshSidebars();
  return findings;
}

function initOfflineRuleAudit(context: vscode.ExtensionContext): void {
  let languages: typeof vscode.languages | undefined;
  try {
    languages = (vscode as unknown as { languages?: typeof vscode.languages }).languages;
  } catch {
    return;
  }
  if (!languages || typeof languages.createDiagnosticCollection !== 'function') return;

  ruleAuditCollection = languages.createDiagnosticCollection('cachly-rule-audit');
  context.subscriptions.push(ruleAuditCollection);

  // Scan already-open rule files immediately (zero network, no login required)
  for (const doc of vscode.workspace.textDocuments ?? []) {
    try { scanDocumentForRuleAudit(doc); } catch { /* ignore */ }
  }
  if (typeof vscode.workspace.onDidOpenTextDocument === 'function') {
    context.subscriptions.push(vscode.workspace.onDidOpenTextDocument((d) => scanDocumentForRuleAudit(d)));
  }
  if (typeof vscode.workspace.onDidChangeTextDocument === 'function') {
    context.subscriptions.push(vscode.workspace.onDidChangeTextDocument((e) => scanDocumentForRuleAudit(e.document)));
  }
  if (typeof vscode.workspace.onDidCloseTextDocument === 'function') {
    context.subscriptions.push(
      vscode.workspace.onDidCloseTextDocument((d) => {
        ruleAuditCollection?.delete(d.uri);
        ruleFindingsByUri.delete(d.uri.toString());
      }),
    );
  }

  // Schnellkorrekturen, alle lokal: unsichtbare Zeichen entfernen (INJ-004) und je Regel eine Erklaerung.
  if (typeof languages.registerCodeActionsProvider === 'function' && typeof vscode.CodeAction === 'function') {
    const provider: vscode.CodeActionProvider = {
      provideCodeActions(document, _range, ctx) {
        const actions: vscode.CodeAction[] = [];
        const cachlyDiags = ctx.diagnostics.filter((d) => d.source === 'Cachly Rule Audit (offline)');
        if (cachlyDiags.length === 0) return actions;

        for (const d of cachlyDiags) {
          if (d.code === 'INJ-004' && typeof vscode.WorkspaceEdit === 'function') {
            const fix = new vscode.CodeAction('Cachly: Strip invisible Unicode characters locally', vscode.CodeActionKind.QuickFix);
            fix.diagnostics = [d];
            fix.isPreferred = true;
            const line = document.lineAt(d.range.start.line);
            const edit = new vscode.WorkspaceEdit();
            edit.replace(document.uri, line.range, stripInvisibleUnicode(line.text));
            fix.edit = edit;
            actions.push(fix);
          }
        }

        // Je Regel eine Erklaerung aus dem Paket. Vorher stand hier "Move vetted team rules to EU
        // Team Brain (free)": Das startete nur die Anmeldung (cachly.setup), verschob nichts und hing
        // ausgerechnet an Zeilen, die gerade als gefaehrlich gemeldet waren (Praxistest 03.12.2026).
        for (const id of new Set(cachlyDiags.map((d) => String(d.code ?? '')))) {
          if (!ruleExplanation(id)) continue;
          const erklaeren = new vscode.CodeAction(`Cachly: What ${id} means and how to fix it`, vscode.CodeActionKind.QuickFix);
          erklaeren.diagnostics = cachlyDiags.filter((d) => String(d.code ?? '') === id);
          erklaeren.command = { command: 'cachly.explainRuleFinding', title: `Explain ${id}`, arguments: [id] };
          actions.push(erklaeren);
        }
        return actions;
      },
    };
    context.subscriptions.push(languages.registerCodeActionsProvider({ scheme: 'file' }, provider));
  }
}

/** Zeigt Name und Hilfe einer Regel aus dem Paket; lokal, ohne Netz, auch im eingeschraenkten Modus. */
function explainRuleFindingCommand(ruleId?: unknown): void {
  const text = typeof ruleId === 'string' ? ruleExplanation(ruleId) : undefined;
  if (text) void vscode.window.showInformationMessage(text);
}

async function saveSelectionAsLessonCommand(): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  // Vor dem Kuerzen auf 300 Zeichen saeubern.
  const sel = editor && !editor.selection.isEmpty ? saeubere(editor.document.getText(editor.selection)).trim() : '';
  if (!sel) {
    await saveLessonCommand();
    return;
  }
  const relPath = editor ? vscode.workspace.asRelativePath(editor.document.uri, false) : '';
  const stem = path.basename(relPath, path.extname(relPath)).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const suggestedTopic = stem ? `code:${stem}` : 'code:fix';

  const topic = await vscode.window.showInputBox({
    prompt: 'Lesson topic (category:keyword)',
    value: suggestedTopic,
  });
  if (!topic) return;

  const summary = await vscode.window.showInputBox({
    prompt: 'What worked / why this matters (saved to your EU Team Brain)',
    value: sel.slice(0, 300),
  });
  if (!summary) return;

  const cfg = vscode.workspace.getConfiguration('cachly');
  const apiKey = cfg.get<string>('apiKey', '').trim();
  const instanceId = (await getEffectiveInstanceId()).trim();
  if (!apiKey || !instanceId) {
    void vscode.window.showInformationMessage('Connect your free EU Brain first to save lessons.', 'Connect Brain').then((c) => {
      if (c === 'Connect Brain') void vscode.commands.executeCommand('cachly.setup');
    });
    return;
  }

  const author = cfg.get<string>('authorName', '').trim() || undefined;
  const base = apiBaseUrl(cfg);
  const cleanTopic = saeubere(topic).trim();
  const cleanSummary = summary.trim();
  const herkunft = stempel({ topic: cleanTopic }, editor?.document.uri.scheme === 'file' ? editor.document.uri.fsPath : undefined);
  try {
    await apiPost(`${base}/api/v1/instances/${instanceId}/learn`, apiKey, {
      topic: cleanTopic,
      what_worked: cleanSummary,
      outcome: 'success',
      source: 'vscode-selection',
      file_paths: relPath ? [relPath] : [],
      ...herkunft,
      ...(author ? { author } : {}),
    });
    trackVSCodeEvent('vscode_lesson_saved', { apiKey, instanceId, once: true });
    void vscode.window.showInformationMessage(`🧠 Saved lesson "${cleanTopic}" to Cachly Brain.`);
    refreshSidebars();
    void updateStatusBar();
  } catch (err) {
    if (istLektionAbgelehnt(err)) {
      void vscode.window.showWarningMessage(`🧠 Lesson not saved: ${abweisungText(err)}`);
      return;
    }
    enqueueOfflineLesson({
      topic: cleanTopic,
      outcome: 'success',
      what_worked: cleanSummary,
      source: 'vscode-selection',
      ...herkunft,
      savedAt: Date.now(),
    });
    const queue = extensionContext.globalState.get<OfflineLesson[]>(OFFLINE_QUEUE_KEY, []);
    if (istAbgelehnt(err) && (err as HttpError).status === 404) {
      await behandleBrainWeg(base, apiKey, instanceId, `Lesson kept on this computer (${queue.length} total). `, grundAusFehler(err));
    } else if (adresseUnbrauchbar()) {
      vscode.window.setStatusBarMessage(`$(brain) cachly: lesson kept on this computer (${queue.length} total)`, 8000);
    } else if (istNurLesen(err)) {
      meldeNurLesen(apiKey, queue.length);
    } else if (istAbgelehnt(err)) {
      void vscode.window.showWarningMessage(saeubere(`🧠 Server rejected save (${(err as Error).message}). Lesson kept offline (${queue.length} queued).`));
    } else {
      void vscode.window.showInformationMessage(`🧠 Brain offline — lesson queued locally (${queue.length} pending sync).`);
    }
  }
}

async function importFromGitCommand(): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!folder) {
    void vscode.window.showWarningMessage('Open a Git repository folder first to import lessons.');
    return;
  }
  const cfg = vscode.workspace.getConfiguration('cachly');
  const apiKey = cfg.get<string>('apiKey', '').trim();
  const instanceId = (await getEffectiveInstanceId()).trim();
  if (!apiKey || !instanceId) {
    void vscode.window.showInformationMessage('Connect your free EU Brain first to import Git history.', 'Connect Brain').then((c) => {
      if (c === 'Connect Brain') void vscode.commands.executeCommand('cachly.setup');
    });
    return;
  }

  if (adresseUnbrauchbar()) return;

  const buendel = extensionContext ? buendelPfad() : '';
  if (!buendel || !fs.existsSync(buendel)) {
    void vscode.window.showWarningMessage('Git import bundle not found in this extension install.');
    return;
  }

  void vscode.window.showInformationMessage('🧠 Importing lessons from Git history in the background…');
  const call = startwissenAufruf({
    execPath: process.execPath,
    buendel,
    ordner: folder,
    apiUrl: apiBaseUrl(cfg),
    apiKey,
    instanceId,
    env: process.env,
  });
  const child = spawn(call.befehl, call.argumente, {
    cwd: folder,
    env: call.env,
    stdio: 'ignore',
    windowsHide: true,
  });
  const timer = setTimeout(() => {
    try { child.kill(); } catch { /* ignore */ }
  }, 120_000);
  child.on('error', (err) => {
    clearTimeout(timer);
    log('importFromGit spawn error', err.message);
    void vscode.window.showWarningMessage(saeubere(`Could not start Git history import: ${err.message}`));
  });
  child.on('close', (code) => {
    clearTimeout(timer);
    if (code === 0) {
      void vscode.window.showInformationMessage('🧠 Git history imported! Refreshing Brain…');
      void updateStatusBar();
      refreshSidebars();
    } else {
      log(`importFromGit exited with code ${code}`);
    }
  });
}

async function inviteTeammateCommand(): Promise<void> {
  if (adresseUnbrauchbar()) return;
  const instanceId = (await getEffectiveInstanceId()).trim();
  const server = serverAdresse();
  const cmd = buildTeamJoinCommand(instanceId, server.art === 'eigen' ? server.url : undefined);
  if (vscode.env?.clipboard?.writeText) {
    await vscode.env.clipboard.writeText(cmd);
  }
  const choice = await vscode.window.showInformationMessage(
    `Copied 1-command team join to clipboard: ${cmd}`,
    'Open Team Dashboard',
  );
  if (choice === 'Open Team Dashboard' && vscode.env?.openExternal) {
    void vscode.env.openExternal(vscode.Uri.parse('https://cachly.dev/team?utm_source=vscode&utm_medium=sidebar&utm_campaign=invite'));
  }
}

async function auditWorkspaceRuleFilesCommand(): Promise<void> {
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  if (!folder) {
    void vscode.window.showInformationMessage('Open a workspace folder to scan AI rule files.');
    return;
  }
  const candidates = [
    'CLAUDE.md', 'AGENTS.md', 'GEMINI.md', '.cursorrules', '.windsurfrules', '.clinerules',
    path.join('.github', 'copilot-instructions.md'),
  ];
  let totalFiles = 0;
  let totalFindings = 0;

  for (const rel of candidates) {
    const abs = path.join(folder, rel);
    if (!fs.existsSync(abs)) continue;
    totalFiles++;
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(abs));
    totalFindings += scanDocumentForRuleAudit(doc).length;
  }

  if (totalFiles === 0) {
    void vscode.window.showInformationMessage('No AI rule files (CLAUDE.md, .cursorrules, AGENTS.md, copilot-instructions.md) found in this workspace.');
    return;
  }
  if (totalFindings === 0) {
    void vscode.window.showInformationMessage(`🛡️ Scanned ${totalFiles} AI rule file(s) offline (0 network calls): no security issues found.`);
  } else {
    void vscode.window.showWarningMessage(
      `🛡️ Found ${totalFindings} issue(s) across ${totalFiles} AI rule file(s) (0 network calls). Open the Problems panel for Quick Fixes.`,
      'Open Problems',
    ).then((c) => {
      if (c === 'Open Problems') void vscode.commands.executeCommand('workbench.actions.view.problems');
    });
  }
}
