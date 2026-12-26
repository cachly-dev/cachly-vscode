// KI-Verbindung in Cursor — rein, vscode-frei, testbar.
//
// ── Warum es diese Datei gibt (14.12.2026) ───────────────────────────────────
//
// Geprueft am installierten Cursor 3.32.25: vscode.lm
// .registerMcpServerDefinitionProvider ist dort da, tut aber nichts ausser
// einer Warnung ("is not supported"). `.mcp.json` liest Cursor auch nicht.
// Die Erweiterung meldete "verbunden", und die KI in Cursor hatte keinen
// einzigen cachly-Befehl.
//
// Cursor hat dafuer eine eigene Schnittstelle: vscode.cursor.mcp.registerServer
// (Dokumentation "MCP Extension API"). Sie schreibt keine Datei ins Projekt.
// Sie nimmt zwei Formen: `url` und `headers` fuer einen Server im Netz, `command`,
// `args` und `env` fuer einen Prozess auf diesem Rechner (eigener Server, mcpProvider.ts).

import { SERVER_NAME } from './mcpJson';
import { istLokal, type McpSpec } from './mcpProvider';

export type CursorServer =
  | { url: string; headers?: Record<string, string> }
  | { command: string; args: string[]; env: Record<string, string> };

export interface CursorMcpSchnittstelle {
  registerServer: (eintrag: { name: string; server: CursorServer }) => void;
  unregisterServer: (name: string) => void;
}

export type CursorZustand =
  | 'angemeldet'
  /** Der Nutzer hat selbst einen cachly-Eintrag in .cursor/mcp.json: keinen zweiten anlegen. */
  | 'eigener-eintrag'
  | 'kein-schluessel'
  | 'kein-cursor'
  | 'fehler';

export interface CursorAnbindung {
  /** Laeuft die Erweiterung in einem Programm mit Cursors Schnittstelle? */
  verfuegbar: boolean;
  /** Anmeldung an den aktuellen Stand angleichen (Schluessel, Brain, Nutzer-Eintrag). */
  refresh: () => void;
  dispose: () => void;
  zustand: () => CursorZustand;
}

function schnittstelle(vs: unknown): CursorMcpSchnittstelle | undefined {
  try {
    const mcp = (vs as { cursor?: { mcp?: Partial<CursorMcpSchnittstelle> } } | undefined)?.cursor?.mcp;
    return typeof mcp?.registerServer === 'function' && typeof mcp.unregisterServer === 'function'
      ? (mcp as CursorMcpSchnittstelle)
      : undefined;
  } catch {
    return undefined;
  }
}

export function erzeugeCursorAnbindung(
  vs: unknown,
  getSpec: () => McpSpec | null,
  hatEigenenEintrag: () => boolean,
): CursorAnbindung {
  const api = schnittstelle(vs);
  if (!api) {
    return { verfuegbar: false, refresh: () => {}, dispose: () => {}, zustand: () => 'kein-cursor' };
  }

  let angemeldet: string | undefined; // Fingerabdruck der laufenden Anmeldung
  let zustand: CursorZustand = 'kein-schluessel';

  const abmelden = (): void => {
    if (angemeldet === undefined) return;
    angemeldet = undefined;
    try { api.unregisterServer(SERVER_NAME); } catch { /* Cursor hat ihn schon vergessen */ }
  };

  return {
    verfuegbar: true,
    refresh: () => {
      try {
        const spec = getSpec();
        if (!spec) { abmelden(); zustand = 'kein-schluessel'; return; }
        if (hatEigenenEintrag()) { abmelden(); zustand = 'eigener-eintrag'; return; }
        const server: CursorServer = istLokal(spec)
          ? { command: spec.command, args: spec.args, env: spec.env }
          : { url: spec.uri, headers: spec.headers };
        const neu = JSON.stringify(server);
        if (neu !== angemeldet) {
          abmelden();
          api.registerServer({ name: SERVER_NAME, server });
          angemeldet = neu;
        }
        zustand = 'angemeldet';
      } catch {
        zustand = 'fehler';
      }
    },
    dispose: abmelden,
    zustand: () => zustand,
  };
}
