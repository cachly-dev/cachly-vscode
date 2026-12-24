// `.mcp.json` fuer Claude Code — rein, vscode-frei, testbar.
//
// ── Warum es diese Datei gibt (12.10.2026) ───────────────────────────────────
//
// Die Erweiterung schrieb bis 0.12.6 den Schluessel im Klartext nach
// `.mcp.json` (mcpServers.cachly.env.CACHLY_JWT). Die Datei liegt im Projekt,
// und `git add .` nimmt sie mit. Gefunden in einer echten VS-Code-Probe: 14 neue
// Dateien, keine davon in .gitignore, der Schluessel in fuenf davon.
//
// Der MCP-Server braucht ihn dort nicht. Er sucht den Schluessel selbst, bei
// jedem Start: Umgebung, dann ~/.cachly/credentials.json (sdk/mcp/src/
// credentials.ts, resolveApiKey; aufgerufen beim Laden von index.ts). Die
// Erweiterung legt ihn dort ab (schluessel.ts). In die Projektdatei gehoeren
// nur die Adresse der API und die Kennung des Brains.

import { parseJsonc } from './config';

export const SERVER_NAME = 'cachly';

/** Umgebungsvariablen, in denen ein Schluessel stehen kann. */
export const SCHLUESSEL_VARIABLEN = ['CACHLY_JWT', 'CACHLY_API_KEY'] as const;

export interface McpJsonEintrag {
  command: string;
  args: string[];
  env: Record<string, string>;
}

/** Der Eintrag fuer `.mcp.json`: Adresse und Kennung, nie ein Schluessel. */
export function cachlyMcpEintrag(apiUrl: string, instanceId: string): McpJsonEintrag {
  return {
    command: 'npx',
    args: ['-y', '@cachly-dev/mcp-server@latest'],
    env: { CACHLY_API_URL: apiUrl, CACHLY_BRAIN_INSTANCE_ID: instanceId },
  };
}

function istObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Prueft, ob eine vorhandene MCP-Konfiguration (.mcp.json, .vscode/mcp.json,
 * .cursor/mcp.json, .zed/settings.json) bereits einen `cachly`-Eintrag hat.
 * Gibt false zurueck, wenn die Datei nur andere MCP-Server enthaelt.
 */
export function hatCachlyMcpEintrag(text: string | undefined): boolean {
  if (!text || text.trim() === '') return false;
  const sauber = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  try {
    const daten = parseJsonc(sauber) as unknown;
    if (!istObjekt(daten)) return false;
    for (const gruppe of ['mcpServers', 'servers', 'context_servers']) {
      const container = daten[gruppe];
      if (istObjekt(container) && SERVER_NAME in container) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Eigene Felder, eigenes env und ein eigener Startbefehl (unter Windows `cmd /c npx …`)
 * bleiben, wie bei `init`. Nur ein Schluessel im Klartext verschwindet.
 */
function mischeEintrag(alt: unknown, neu: McpJsonEintrag): Record<string, unknown> {
  if (!istObjekt(alt)) return { ...neu };
  const env = istObjekt(alt.env) ? { ...alt.env } : {};
  for (const name of SCHLUESSEL_VARIABLEN) if (istEchterSchluessel(env[name])) delete env[name];
  const args = Array.isArray(alt.args) ? alt.args : [];
  const paket = args.findIndex((a) => typeof a === 'string' && /^@cachly-dev\/mcp-server(@|$)/.test(a));
  const starter = typeof alt.command === 'string' && alt.command.trim() && paket >= 0
    ? { command: alt.command, args: [...args.slice(0, paket), neu.args[neu.args.length - 1]] }
    : { command: neu.command, args: neu.args };
  // `url` und `headers` eines alten Remote-Eintrags gehen: neben `command` waeren sie ungueltig.
  const { url: _u, serverUrl: _s, httpUrl: _h, headers: _k, type, ...eigene } = alt;
  return { ...eigene, ...(type === 'stdio' ? { type } : {}), ...starter, env: { ...env, ...neu.env } };
}

/**
 * Setzt den cachly-Eintrag in den Text einer `.mcp.json` und laesst alle
 * anderen Server und Felder stehen. Fehlt die Datei oder ist sie leer, beginnt
 * eine neue. Laesst sie sich nicht lesen, kommt undefined zurueck.
 */
export function fuegeInMcpJsonEin(vorhanden: string | undefined, apiUrl: string, instanceId: string): string | undefined {
  let daten: { mcpServers?: Record<string, unknown> } = {};
  // 03.11.2026 (vscode-2): Eine Datei, die da ist, sich aber nicht lesen laesst (Tippfehler,
  // halb gespeichert), wird NICHT ersetzt: sonst gehen alle anderen MCP-Server des
  // Nutzers still verloren. Rueckgabe undefined = nichts schreiben. Leer = neue Datei.
  if (vorhanden !== undefined && vorhanden.trim() !== '') {
    try {
      const gelesen = parseJsonc(vorhanden.charCodeAt(0) === 0xfeff ? vorhanden.slice(1) : vorhanden) as unknown;
      if (!istObjekt(gelesen)) return undefined;
      daten = gelesen as typeof daten;
    } catch {
      return undefined;
    }
  }
  if (daten.mcpServers != null && !istObjekt(daten.mcpServers)) return undefined;
  const servers = (daten.mcpServers ??= {});
  servers[SERVER_NAME] = mischeEintrag(servers[SERVER_NAME], cachlyMcpEintrag(apiUrl, instanceId));
  return JSON.stringify(daten, null, 2);
}

/** Ein Platzhalter wie `${CACHLY_JWT}` oder `${env:CACHLY_JWT}` ist kein Schluessel. */
function istEchterSchluessel(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== '' && !/^\$\{[^}]*\}$/.test(v.trim());
}

export type McpJsonBereinigung =
  /** Kein Schluessel im cachly-Eintrag (oder keine Datei). */
  | { zustand: 'sauber' }
  /** Ein Schluessel steht drin, gehoert aber nicht uns: die Datei bleibt, wie sie ist. */
  | { zustand: 'fremd'; schluessel: string }
  /** Ein Schluessel steht drin, die Datei laesst sich nicht verlustfrei umschreiben (Kommentare, kein JSON). */
  | { zustand: 'offen'; schluessel?: string }
  | { zustand: 'bereinigt'; schluessel: string; text: string };

/**
 * Nimmt den Schluessel aus dem cachly-Eintrag einer MCP-Konfiguration. Gilt
 * fuer `.mcp.json` (`mcpServers`) und `.vscode/mcp.json` (`servers`).
 *
 * Nur der cachly-Eintrag wird angefasst, und nur sein Schluessel: andere
 * Server, `inputs`, `envFile` und jede andere Umgebungsvariable bleiben.
 * `gehoertUns` entscheidet, ob der gefundene Schluessel einer ist, den wir
 * kennen (der der Erweiterung oder der im Heimordner). Eine Datei aus einem
 * fremden Repository mit dem Schluessel eines anderen Menschen rufen wir
 * nicht an: sie waere danach ein Unterschied im Git-Stand, den niemand
 * bestellt hat.
 */
export function entferneSchluesselAusMcpJson(
  text: string | undefined,
  gehoertUns: (schluessel: string) => boolean,
): McpJsonBereinigung {
  if (!text || text.trim() === '') return { zustand: 'sauber' };
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // Editoren unter Windows setzen gern eine Byte-Order-Marke davor
  let daten: unknown;
  try {
    daten = JSON.parse(text);
  } catch {
    // Kommentare oder kaputtes JSON. Ob ein Schluessel drinsteht, sagt parseJsonc;
    // umschreiben duerfen wir die Datei so nicht (Kommentare gingen verloren).
    try {
      daten = parseJsonc(text);
    } catch {
      return { zustand: 'sauber' };
    }
    const k = gefundenerSchluessel(daten);
    return k ? { zustand: 'offen', schluessel: k } : { zustand: 'sauber' };
  }
  const schluessel = gefundenerSchluessel(daten);
  if (!schluessel) return { zustand: 'sauber' };
  if (!gehoertUns(schluessel)) return { zustand: 'fremd', schluessel };

  for (const gruppe of ['mcpServers', 'servers']) {
    const eintrag = (istObjekt(daten) && istObjekt(daten[gruppe]) ? (daten[gruppe] as Record<string, unknown>)[SERVER_NAME] : undefined);
    if (!istObjekt(eintrag) || !istObjekt(eintrag.env)) continue;
    for (const name of SCHLUESSEL_VARIABLEN) delete eintrag.env[name];
  }
  const ende = /\n$/.test(text) ? '\n' : '';
  return { zustand: 'bereinigt', schluessel, text: JSON.stringify(daten, null, 2) + ende };
}

/** Der erste echte Schluessel im cachly-Eintrag, unter `mcpServers` oder `servers`. */
export function gefundenerSchluessel(daten: unknown): string | undefined {
  if (!istObjekt(daten)) return undefined;
  for (const gruppe of ['mcpServers', 'servers']) {
    const g = daten[gruppe];
    const eintrag = istObjekt(g) ? g[SERVER_NAME] : undefined;
    const env = istObjekt(eintrag) ? eintrag.env : undefined;
    if (!istObjekt(env)) continue;
    for (const name of SCHLUESSEL_VARIABLEN) {
      if (istEchterSchluessel(env[name])) return env[name].trim();
    }
  }
  return undefined;
}
