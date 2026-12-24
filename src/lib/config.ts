// Pure, vscode-free configuration helpers — fully unit-testable.
//
// These encode the config-resolution rules that have historically caused
// "Brain: OFFLINE" bugs. Keeping them here (with no `vscode` import) means they
// can be exercised by fast unit tests without the VS Code test host.

export const DEFAULT_API_URL = 'https://api.cachly.dev';

/**
 * Normalize a user-provided API base URL.
 *
 * vscode's `config.get(key, default)` only returns the default when the value
 * is `undefined`. A user who sets `cachly.apiUrl` to an EMPTY STRING (a common
 * stale-setting mistake) would otherwise get `''` back, turning every request
 * into a host-less relative URL that always fails → "Brain: OFFLINE" forever.
 *
 * Rules: empty/whitespace → fallback; trailing slashes stripped so URL
 * concatenation (`${base}/api/...`) never produces a double slash.
 */
export function normalizeBaseUrl(
  raw: string | undefined | null,
  fallback: string = DEFAULT_API_URL,
): string {
  const v = (raw ?? '').trim();
  return (v || fallback).replace(/\/+$/, '');
}

/**
 * Validate and normalize an API base URL for authenticated requests.
 * Allows https:// anywhere and http:// only on loopback (localhost, 127.0.0.1, [::1])
 * for local development/tests. Any other scheme or malformed URL falls back to DEFAULT_API_URL.
 */
export function normalizeSafeApiUrl(
  raw: string | undefined | null,
  fallback: string = DEFAULT_API_URL,
): string {
  const candidate = normalizeBaseUrl(raw, fallback);
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') return candidate;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]')
    ) {
      return candidate;
    }
  } catch { /* fall through to default */ }
  return normalizeBaseUrl(fallback, DEFAULT_API_URL);
}

export interface InstanceIdSources {
  /** cachly.instanceId at the user/global scope. */
  global: string;
  /** Folder-scoped setting (multi-root workspaces); only used when it differs from global. */
  folder?: string;
  /** Value read FRESH from the git-root `.vscode/settings.json` (source of truth). */
  fileId?: string;
  /** Cached gitRootInstanceMap value for this git root (fallback only). */
  cached?: string;
}

export type InstanceIdSource = 'folder' | 'file' | 'cache' | 'global' | 'none';

export interface InstanceIdResolution {
  id: string;
  source: InstanceIdSource;
}

/**
 * Resolve the effective Brain instance id from all candidate sources.
 *
 * Precedence (highest first):
 *   1. folder-scoped setting (multi-root) when it differs from global
 *   2. on-disk `.vscode/settings.json` in the git root  ← source of truth
 *   3. cached gitRootInstanceMap value  ← fallback only (file unreadable/missing)
 *   4. global setting
 *
 * The file beats the cache on purpose: a previous bug checked the cache FIRST
 * and never invalidated it, so editing `.vscode/settings.json` (e.g. fixing a
 * stale/foreign instance id) had no effect and the status bar stayed OFFLINE.
 */
export function resolveInstanceId(s: InstanceIdSources): InstanceIdResolution {
  if (s.folder && s.folder !== s.global) return { id: s.folder, source: 'folder' };
  if (s.fileId) return { id: s.fileId, source: 'file' };
  if (s.cached) return { id: s.cached, source: 'cache' };
  if (s.global) return { id: s.global, source: 'global' };
  return { id: '', source: 'none' };
}

export type BrainStatus =
  | 'healthy'
  | 'empty'
  | 'degraded'
  | 'unreachable'
  | 'setup_needed'
  | 'not_found';

/**
 * Map an instance-fetch HTTP status to a Brain health status.
 *
 * 401/403 → re-auth needed (key expired/revoked); 404 → the instance id points
 * at something this key can't see (stale/foreign id) — a distinct, actionable
 * state, NOT a generic network "unreachable". Everything else → unreachable.
 */
export function classifyInstanceError(status: number): BrainStatus {
  if (status === 401 || status === 403) return 'setup_needed';
  if (status === 404) return 'not_found';
  return 'unreachable';
}

/** Validate the Cachly API key format (cky_live_… / cky_trial_… / cky_test_…). */
export function isValidApiKey(key: string | undefined | null): boolean {
  return /^cky_(live|trial|test)_[A-Za-z0-9]+$/.test((key ?? '').trim());
}

/** Validate a Brain instance id (UUID v4-ish; accepts any hex UUID shape). */
export function isValidInstanceId(id: string | undefined | null): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((id ?? '').trim());
}

/** Build the canonical instance URL — used by health checks and the Brain Doctor. */
export function instanceUrl(baseUrl: string, instanceId: string): string {
  return `${normalizeBaseUrl(baseUrl)}/api/v1/instances/${instanceId}`;
}

/**
 * Build the `.git/hooks/post-commit` CLS (Continuous Learning Stream) script.
 *
 * Robustness — the previous inline version interpolated the commit message into
 * a `node -e "... message:'$MSG' ..."` JS string, so any message with an
 * apostrophe ("don't") produced invalid JS and the hook silently ingested
 * nothing (and was injectable). This version:
 *   • passes message/sha/files to node via ENVIRONMENT VARIABLES (no JS-source
 *     interpolation → no quoting/injection breakage), and
 *   • hands the JSON to the CLI via execFileSync (no shell re-parsing).
 *   • embeds NO key (v3, 12.10.2026). v2 wrote `export CACHLY_JWT="…"` into
 *     .git/hooks/post-commit, a file inside the project folder. `cls-ingest`
 *     resolves its key at run time (env, then ~/.cachly/credentials.json).
 *
 * Kept in sync with sdk/mcp/src/cls-hook.ts (test: config.test.ts liest dort
 * CLS_NODE_PROGRAM und vergleicht).
 *
 * v4 (03.11.2026): v3 rief `execFileSync('npx', …)` ohne Shell — unter Windows
 * ist npx aber npx.cmd, Node meldet ENOENT, und `catch{}` schluckte es. Unter
 * Windows kam kein Commit im Brain an. v4 startet npm's npx-cli.js mit dem
 * laufenden node selbst (Begruendung und Messung: sdk/mcp/src/cls-hook.ts).
 *
 * v5 (24.12.2026): Pfade roh (Umlaute) und je Zeile einer; siehe dort.
 */
export const CLS_HOOK_VERSION = 'v5';

export const CLS_NODE_PROGRAM =
  "try{" +
  "var cp=require('child_process'),pa=require('path'),fs=require('fs');" +
  "var p={instance_id:process.env.CACHLY_BRAIN_INSTANCE_ID,source:'git_commit'," +
  "payload:{message:Array.from(process.env.CLS_MSG||'').slice(0,200).join(''),sha:process.env.CLS_SHA||''," +
  "files:(process.env.CLS_FILES||'').split(String.fromCharCode(10)).filter(Boolean)}};" +
  "var a=['-y','@cachly-dev/mcp-server@latest','cls-ingest',JSON.stringify(p)];" +
  "var o={stdio:'ignore',timeout:30000};" +
  "var d=pa.dirname(process.execPath);" +
  "var c=[pa.join(d,'node_modules','npm','bin','npx-cli.js'),pa.join(d,'..','lib','node_modules','npm','bin','npx-cli.js')]" +
  ".filter(function(f){return fs.existsSync(f)})[0];" +
  "if(c){cp.execFileSync(process.execPath,[c].concat(a),o)}" +
  "else if(process.platform!=='win32'){cp.execFileSync('npx',a,o)}" +
  "}catch(e){}";

/**
 * Die Instanz-ID steht im Git-Hook in doppelten Anfuehrungszeichen eines
 * Shell-Skripts, das bei jedem Commit laeuft — auch ausserhalb von VS Code.
 * Sie kann aus `cachly.instanceId` in `.vscode/settings.json` eines geklonten
 * Repos kommen (Arbeitsbereichs-Einstellung, extension.ts writeWorkspaceFiles).
 * Ein Wert wie `x"; curl …|sh; "` liefe dann bei jedem Commit. Bis 0.12.16
 * stand sie hier ungeprueft (05.11.2026). Dieselbe Regel wie
 * instanzIdFuerSkript in sdk/mcp/src/git-ohne-shell.ts; JetBrains filtert ebenso.
 */
export const INSTANZ_ID_MUSTER = /^[A-Za-z0-9_-]{1,64}$/;

export function buildClsPostCommitHook(instanceId: string): string {
  if (!INSTANZ_ID_MUSTER.test(instanceId)) {
    throw new Error('instance id has characters that do not belong in a git hook (allowed: letters, digits, _ and -); hook not written');
  }
  const nodeProgram = CLS_NODE_PROGRAM;
  return [
    `#!/bin/sh`,
    `# cachly CLS — Continuous Learning Stream ${CLS_HOOK_VERSION} (installed by Cachly VS Code extension)`,
    `# Runs silently on every commit to keep your brain up to date.`,
    `export CACHLY_BRAIN_INSTANCE_ID="${instanceId}"`,
    `CLS_SHA=$(git rev-parse HEAD 2>/dev/null || echo "")`,
    `CLS_MSG=$(git log -1 --pretty=%B 2>/dev/null | head -1 | cut -c1-1000)`,
    `CLS_FILES=$(git -c core.quotePath=false diff-tree --no-commit-id -r --name-only HEAD 2>/dev/null | head -n 300)`,
    `export CLS_SHA CLS_MSG CLS_FILES`,
    `node -e "${nodeProgram}" 2>/dev/null &`,
    `exit 0`,
  ].join('\n');
}

/**
 * Parse JSONC (JSON with Comments) — the format VS Code uses for settings.json.
 *
 * Plain `JSON.parse` THROWS on `//` / `/* *​/` comments and trailing commas,
 * which previously made the extension fall back to a stale cached instance id
 * (→ 404 on every recall, "Brain: OFFLINE") and could even wipe the user's
 * settings.json on setup. This strips comments and trailing commas that are
 * OUTSIDE string literals, then hands the result to JSON.parse.
 */
export function parseJsonc(text: string): Record<string, unknown> {
  const { ohne } = ohneKommentare(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  // Kommas am Ende weg, aber nie innerhalb einer Zeichenkette ("Bash(echo [x,])").
  const out = ohne.replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, (_, s?: string) => s ?? '');
  return JSON.parse(out) as Record<string, unknown>;
}

/** Stehen Kommentare in der Datei? Umschreiben mit JSON.stringify wuerde sie loeschen. */
export function hatKommentare(text: string): boolean {
  return ohneKommentare(text).gefunden;
}

function ohneKommentare(text: string): { ohne: string; gefunden: boolean } {
  let gefunden = false;
  const ohne = text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g, (_, s?: string) => {
    if (s === undefined) gefunden = true;
    return s ?? '';
  });
  return { ohne, gefunden };
}
