// KI-Verbindung in Windsurf — vscode-frei, testbar.
//
// ── Warum es diese Datei gibt (14.12.2026) ───────────────────────────────────
//
// Windsurf hat in seinem Erweiterungs-Host kein
// vscode.lm.registerMcpServerDefinitionProvider (geprueft an 1.99.3) und liest
// MCP-Server nur aus <Heim>/.codeium/windsurf/mcp_config.json. Die
// Erweiterung schrieb dort nie etwas: keine KI-Verbindung in Windsurf.
//
// Geschrieben wird derselbe Eintrag wie in `.mcp.json`: Adresse und Kennung,
// nie ein Schluessel. Den liest der Server aus ~/.cachly/credentials.json.

import { existsSync } from 'node:fs';
import { chmod, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fuegeInMcpJsonEin, hatCachlyMcpEintrag } from './mcpJson';

export type WindsurfErgebnis = 'geschrieben' | 'schon-da' | 'kaputt' | 'kein-windsurf' | 'fehler';

export function windsurfMcpPfad(heim: string): string {
  return join(heim, '.codeium', 'windsurf', 'mcp_config.json');
}

/** Dateien, die diese Sitzung selbst beschrieben hat. */
const vonUns = new Set<string>();
let kette: Promise<unknown> = Promise.resolve();

export function bindeWindsurfAn(heim: string, apiUrl: string, instanceId: string): Promise<WindsurfErgebnis> {
  // Beim Start fragen zwei Wege fast gleichzeitig. Nacheinander liest keiner
  // eine halb geschriebene Datei.
  const lauf = kette.then(() => anbinden(heim, apiUrl, instanceId));
  kette = lauf.catch(() => undefined);
  return lauf;
}

/**
 * In einem Zug ersetzen: bricht das Schreiben ab, bleibt die alte Datei ganz.
 * Verlinkte Dateien bleiben verlinkt, die Rechte bleiben (andere Server in der
 * Datei koennen Schluessel tragen).
 */
async function ersetzeDatei(pfad: string, inhalt: string, gibtEs: boolean): Promise<void> {
  const ziel = gibtEs ? await realpath(pfad) : pfad;
  const modus = gibtEs ? (await stat(ziel)).mode & 0o777 : undefined;
  const tmp = `${ziel}.cachly-tmp-${process.pid}`;
  try {
    await writeFile(tmp, inhalt, 'utf8');
    if (modus !== undefined) await chmod(tmp, modus);
    await rename(tmp, ziel);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function anbinden(heim: string, apiUrl: string, instanceId: string): Promise<WindsurfErgebnis> {
  // Den Ordner legt Windsurf selbst an. Ohne ihn ist hier kein Windsurf.
  if (!existsSync(join(heim, '.codeium', 'windsurf'))) return 'kein-windsurf';
  const pfad = windsurfMcpPfad(heim);
  try {
    let roh: string | undefined;
    try {
      roh = await readFile(pfad, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return 'fehler';
    }
    if (roh !== undefined && roh.trim() !== '') {
      // Nur eine Datei, die reines JSON ist, laesst sich ohne Verlust neu
      // schreiben. Kommentare gingen verloren, ein Tippfehler noch mehr.
      try {
        JSON.parse(roh.charCodeAt(0) === 0xfeff ? roh.slice(1) : roh);
      } catch {
        return 'kaputt';
      }
      // Ein vorhandener Eintrag gehoert dem Nutzer (oder der CLI).
      if (hatCachlyMcpEintrag(roh)) return vonUns.has(pfad) ? 'geschrieben' : 'schon-da';
    }
    const neu = fuegeInMcpJsonEin(roh, apiUrl, instanceId);
    if (neu === undefined) return 'kaputt';
    await ersetzeDatei(pfad, neu + '\n', roh !== undefined);
    vonUns.add(pfad);
    return 'geschrieben';
  } catch {
    return 'fehler';
  }
}
