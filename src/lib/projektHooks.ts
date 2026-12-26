// Hooks im Projekt: der Git-Hook nach jedem Commit (CLS) und die Hooks fuer
// Claude Code (Ambient Recall). vscode-frei, damit ein Test sie auf einem
// Temp-Ordner laufen lassen und danach jede Datei auf den Schluessel pruefen kann.
//
// Beide tragen seit 12.10.2026 KEINEN Schluessel mehr. Bis 0.12.6 stand er in
// `.git/hooks/post-commit` (`export CACHLY_JWT=...`) und in den vier Skripten
// unter `.claude/hooks/` (`process.env.CACHLY_JWT = '...'`). Die Skripte sind
// Projektdateien, die `git add .` einsammelt. Die Hooks finden den Schluessel
// jetzt selbst: Umgebung, dann ~/.cachly/credentials.json (hook-zugang.ts).

import * as fs from 'fs';
import * as path from 'path';
import { ersetzeDatei } from './dateiErsetzen';
import { buildClsPostCommitHook, CLS_HOOK_VERSION, hatKommentare, parseJsonc } from './config';
import { adresseImHook, setzeInHook, setzeInstanzImGitHook } from './eigenerServer';
import { leseServerAdresse } from './serverAdresse';
import {
  apiZeile,
  buildAmbientHook,
  mergeAmbientSettings,
  AMBIENT_SCRIPT_NAMES,
  AMBIENT_HOOK_VERSION,
  HOOK_BUENDEL,
  type AmbientHookEvent,
  type AmbientHookPaths,
  type ClaudeSettingsLike,
} from './ambient';

const istObjekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

type Log = (message: string, ...details: unknown[]) => void;
const keinLog: Log = () => undefined;

/** Ein cachly-Block im Git-Hook, von der Markierung bis zum `exit 0` (mit Shebang davor, falls er allein steht). */
const CLS_BLOCK = /(?:#!\/bin\/sh\n)?# cachly CLS[\s\S]*?\nexit 0\n?/;

/**
 * Die Adresse, die in einen Hook gehoert. `apiUrl` fehlt (Altbestand): die, die schon dort steht.
 * Sonst die eingestellte; beim Server von cachly keine, denn der ist die Vorgabe.
 */
function hookAdresse(apiUrl: string | undefined, vorhanden: string): string | undefined {
  if (apiUrl === undefined) return adresseImHook(vorhanden);
  const server = leseServerAdresse(apiUrl);
  return server.art === 'standard' ? undefined : server.url;
}

/**
 * Installiert den CLS-Git-Hook (post-commit). Idempotent: ein alter cachly-Block
 * (auch einer mit Schluessel) wird an Ort und Stelle ersetzt, ein fremder Hook
 * ohne cachly-Block bekommt unseren angehaengt. Wirft nie.
 *
 * Ein aktueller Block bleibt stehen, bekommt aber Brain und Server dieses Projekts
 * (26.12.2026): Er kann aus der Zeit vor dem eigenen Server stammen, und ohne Adresse
 * ginge jeder Commit samt Schluessel an api.cachly.dev.
 */
export async function installiereClsHook(root: string, instanceId: string, log: Log = keinLog, apiUrl?: string): Promise<void> {
  try {
    const gitDir = path.join(root, '.git');
    if (!fs.existsSync(gitDir)) return; // kein Git-Ordner (oder eine Worktree-Datei): auslassen
    const hookDir = path.join(gitDir, 'hooks');
    const hookPath = path.join(hookDir, 'post-commit');
    await fs.promises.mkdir(hookDir, { recursive: true });
    let vorhanden = '';
    try { vorhanden = await fs.promises.readFile(hookPath, 'utf8'); } catch { /* noch keiner */ }
    const adresse = hookAdresse(apiUrl, vorhanden);
    const hookScript = setzeInHook(buildClsPostCommitHook(instanceId) + '\n', () => adresse).trimEnd();

    if (!vorhanden) {
      await ersetzeDatei(hookPath, hookScript + '\n');
      try { await fs.promises.chmod(hookPath, 0o755); } catch { /* Windows */ }
      log('Installed CLS hook at .git/hooks/post-commit');
      return;
    }
    if (vorhanden.includes(`cachly CLS — Continuous Learning Stream ${CLS_HOOK_VERSION}`)) {
      const angeglichen = setzeInHook(setzeInstanzImGitHook(vorhanden, instanceId), () => adresse);
      if (angeglichen !== vorhanden) await ersetzeDatei(hookPath, angeglichen);
      log(`CLS hook ${angeglichen === vorhanden ? 'already current' : 'pointed to this Brain and server'} in .git/hooks/post-commit`);
      return;
    }
    if (CLS_BLOCK.test(vorhanden)) {
      const ersetzt = vorhanden.replace(CLS_BLOCK, () => hookScript);
      await ersetzeDatei(hookPath, ersetzt.endsWith('\n') ? ersetzt : ersetzt + '\n');
      try { await fs.promises.chmod(hookPath, 0o755); } catch { /* Windows */ }
      log('Upgraded CLS hook in .git/hooks/post-commit');
      return;
    }
    await ersetzeDatei(hookPath, vorhanden.trimEnd() + '\n\n' + hookScript + '\n');
    log('Appended CLS hook to existing .git/hooks/post-commit');
  } catch (e) {
    log('CLS hook install skipped (non-critical)', (e as Error).message);
  }
}

/**
 * Installiert die Ambient-Recall-Hooks (v5): vier kleine Skripte, das Buendel
 * daneben und die Eintraege in `.claude/settings.json`. Idempotent und
 * schonend: fremde Hooks bleiben, alte cachly-Eintraege werden ersetzt.
 * Dasselbe Ergebnis wie `installAmbientHooks` in sdk/mcp. Wirft nie.
 *
 * @param buendelQuelle  Pfad zu `cachly-ambient-einblendung.mjs` (liegt in der Erweiterung unter hooks/).
 */
export async function installiereAmbientHooks(
  root: string,
  instanceId: string,
  buendelQuelle: string,
  log: Log = keinLog,
  /** Fehlt sie (Altbestand), bleibt die Adresse, die schon im Skript steht. */
  apiUrl?: string,
): Promise<void> {
  try {
    const hookDir = path.join(root, '.claude', 'hooks');
    // Ohne Buendel taten die Skripte nichts: dann lieber gar nichts schreiben.
    let buendel: string;
    try {
      buendel = await fs.promises.readFile(buendelQuelle, 'utf8');
    } catch (e) {
      log(`Ambient hooks skipped: bundle ${HOOK_BUENDEL} not readable`, (e as Error).message);
      return;
    }
    await fs.promises.mkdir(hookDir, { recursive: true });

    let geschrieben = false;
    const buendelPfad = path.join(hookDir, HOOK_BUENDEL);
    let altBuendel = '';
    try { altBuendel = await fs.promises.readFile(buendelPfad, 'utf8'); } catch { /* neu */ }
    // Das Buendel zuerst: ein Skript, das schon laeuft, darf es nie halb geschrieben vorfinden.
    if (altBuendel !== buendel) {
      await ersetzeDatei(buendelPfad, buendel);
      geschrieben = true;
    }

    const events: AmbientHookEvent[] = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'Stop'];
    // In settings.json steht der Pfad projektbezogen, nicht absolut (04.11.2026):
    // die Datei wird oft eingecheckt, und ein absoluter Pfad brach bei jedem
    // Kollegen und nach jedem Verschieben. Gemessen mit Claude Code 2.1.314
    // unter Windows: `node "${CLAUDE_PROJECT_DIR}/…"` laeuft wie der absolute
    // Pfad; aus einem Unterordner gestartet laedt Claude Code die Projekt-
    // settings.json gar nicht — der absolute Pfad hatte dort keinen Vorteil.
    // Dieselbe Form wie sdk/mcp/src/ambient-hooks.ts (installAmbientHooks).
    const paths = {} as AmbientHookPaths;
    for (const event of events) {
      const p = path.join(hookDir, AMBIENT_SCRIPT_NAMES[event]);
      paths[event] = `\${CLAUDE_PROJECT_DIR}/.claude/hooks/${AMBIENT_SCRIPT_NAMES[event]}`;
      let prev = '';
      try { prev = await fs.promises.readFile(p, 'utf8'); } catch { /* neu */ }
      const script = buildAmbientHook(event, instanceId, hookAdresse(apiUrl, prev)) + '\n';
      if (prev !== script) {
        await ersetzeDatei(p, script);
        try { await fs.promises.chmod(p, 0o755); } catch { /* Windows */ }
        geschrieben = true;
      }
    }

    const settingsPath = path.join(root, '.claude', 'settings.json');
    let existing: ClaudeSettingsLike = {};
    let lesbar = true;
    try {
      const roh = await fs.promises.readFile(settingsPath, 'utf8');
      if (hatKommentare(roh)) throw new Error('it contains comments, which rewriting would delete');
      existing = (roh.trim() ? parseJsonc(roh) : {}) as ClaudeSettingsLike;
      if (!istObjekt(existing) || (existing.hooks !== undefined && !istObjekt(existing.hooks))) {
        throw new Error('it is not a settings object');
      }
    } catch (e) {
      try {
        await fs.promises.stat(settingsPath);
        lesbar = false; // gibt es, laesst sich aber nicht lesen: nie ueberschreiben
        log('.claude/settings.json left untouched, hooks not wired', (e as Error).message);
      } catch { /* wirklich neu */ }
    }
    if (lesbar) {
      const { settings, changed } = mergeAmbientSettings(existing, paths);
      if (changed) {
        await ersetzeDatei(settingsPath, JSON.stringify(settings, null, 2) + '\n');
        geschrieben = true;
      }
    }
    if (geschrieben) log(`Ambient Recall hooks installed/updated (.claude/hooks, ${AMBIENT_HOOK_VERSION})`);
  } catch (e) {
    log('Ambient hooks install skipped (non-critical)', (e as Error).message);
  }
}

const COPILOT_DIR = '.github/hooks';
const COPILOT_SKRIPT = 'cachly-ambient-copilot.mjs';
const COPILOT_ZEITEN = { sessionStart: 30, userPromptSubmitted: 10, postToolUse: 5 } as const;

/**
 * Hooks fuer GitHub Copilot in `.github/hooks/`. VS Code liest die Claude-Hooks
 * aus `.claude/settings.json` ab Werk NICHT (`chat.useClaudeHooks` = false):
 * ohne diese Dateien gab es in Copilot weder Briefing noch Einblendung
 * (Live-Test 08.12.2026, 0.14.4). Dasselbe Ergebnis wie `installCopilotHooks`
 * in sdk/mcp; der Test vergleicht beide. Fremde Eintraege bleiben. Wirft nie.
 */
export async function installiereCopilotHooks(
  root: string,
  instanceId: string,
  buendelQuelle: string,
  log: Log = keinLog,
  apiUrl?: string,
): Promise<void> {
  try {
    const buendel = await fs.promises.readFile(buendelQuelle, 'utf8');
    const hookDir = path.join(root, '.github', 'hooks');
    const configPfad = path.join(hookDir, 'cachly-ambient.json');

    // Erst die Konfiguration: laesst sie sich nicht lesen, bleibt alles unberuehrt.
    let roh = '';
    try { roh = await fs.promises.readFile(configPfad, 'utf8'); } catch { /* neu */ }
    const vorhanden = roh.trim() ? JSON.parse(roh.replace(/^\uFEFF/, '')) : {};
    const hooks: Record<string, unknown> = { ...(vorhanden.hooks ?? {}) };
    for (const [ereignis, timeoutSec] of Object.entries(COPILOT_ZEITEN)) {
      const alt = hooks[ereignis] ?? [];
      if (!Array.isArray(alt)) throw new Error(`${ereignis} is not a list`);
      hooks[ereignis] = [
        ...alt.filter((h) => !String(h?.command ?? '').includes('cachly-ambient')),
        { type: 'command', command: `node ${COPILOT_DIR}/${COPILOT_SKRIPT} ${ereignis}`, cwd: '.', timeoutSec },
      ];
    }
    const datei = { ...vorhanden, version: typeof vorhanden.version === 'number' ? vorhanden.version : 1, hooks };

    const skript = [
      `#!/usr/bin/env node`,
      `// cachly Ambient Recall — VS Code / Copilot ${AMBIENT_HOOK_VERSION}`,
      `// Einblendung fuer VS Code / Copilot: ${Object.keys(COPILOT_ZEITEN).join(', ')}.`,
      `// Blockiert nie: jeder Fehler endet mit Exit 0. Ruft das Buendel daneben`,
      `// (${HOOK_BUENDEL}) in diesem Prozess.`,
      `process.env.CACHLY_BRAIN_INSTANCE_ID = '${instanceId.replace(/[^A-Za-z0-9_-]/g, '')}';`,
      ...apiZeile(apiUrl),
      `process.argv.push('--copilot');`,
      `try {`,
      `  await import('./${HOOK_BUENDEL}');`,
      `} catch {`,
      `  process.exit(0);`,
      `}`,
      ``,
    ].join('\n');

    await fs.promises.mkdir(hookDir, { recursive: true });
    let geschrieben = false;
    const schreibe = async (ziel: string, inhalt: string) => {
      let alt = '';
      try { alt = await fs.promises.readFile(ziel, 'utf8'); } catch { /* neu */ }
      if (alt === inhalt) return;
      await ersetzeDatei(ziel, inhalt);
      geschrieben = true;
    };
    await schreibe(path.join(hookDir, HOOK_BUENDEL), buendel);
    await schreibe(path.join(hookDir, COPILOT_SKRIPT), skript);
    if (!roh || JSON.stringify(datei) !== JSON.stringify(vorhanden)) {
      await schreibe(configPfad, JSON.stringify(datei, null, 2) + '\n');
    }
    if (geschrieben) log(`Copilot hooks installed/updated (${COPILOT_DIR}, ${AMBIENT_HOOK_VERSION})`);
  } catch (e) {
    log('Copilot hooks install skipped (non-critical)', (e as Error).message);
  }
}

/**
 * Das Buendel in Projekten auffrischen, in denen schon eines liegt.
 *
 * Bis 0.12.18 kam ein neues Buendel nur mit "cachly: Setup" ins Projekt: ein
 * Update der Erweiterung allein liess die alte Datei liegen. Am 12.11.2026 hiess
 * das: der Filter fuer private und Gruppen-Lektionen (MCP 0.10.250) waere bei
 * keinem bestehenden Projekt angekommen.
 *
 * Ersetzt wird NUR das Buendel und NUR, wo es schon liegt. Neue Hooks legt
 * weiter allein das Einrichten an. Geschrieben wird ueber eine Nachbardatei und
 * Umbenennen: ein Hook, der gerade startet, darf keine halbe Datei laden.
 *
 * @returns die Pfade, die neu geschrieben wurden
 */
export async function frischeBuendelAuf(ordner: string[], buendelQuelle: string, log: Log = keinLog): Promise<string[]> {
  let neu: string;
  try {
    neu = await fs.promises.readFile(buendelQuelle, 'utf8');
  } catch (e) {
    log(`Hook bundle refresh skipped: ${HOOK_BUENDEL} not readable`, (e as Error).message);
    return [];
  }
  const geschrieben: string[] = [];
  const ziele = [...new Set(ordner)].flatMap((o) =>
    ['.claude', '.github'].map((d) => path.join(o, d, 'hooks', HOOK_BUENDEL)));
  for (const ziel of ziele) {
    let alt: string;
    try {
      alt = await fs.promises.readFile(ziel, 'utf8');
    } catch {
      continue; // kein Buendel im Projekt: nichts anlegen
    }
    if (alt === neu) continue;
    try {
      await ersetzeDatei(ziel, neu);
      geschrieben.push(ziel);
    } catch (e) {
      log('Hook bundle refresh failed (non-critical)', ziel, (e as Error).message);
    }
  }
  if (geschrieben.length) log('Hook bundle refreshed', geschrieben);
  return geschrieben;
}
