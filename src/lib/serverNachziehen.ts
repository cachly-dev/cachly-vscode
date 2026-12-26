// Vorhandene Projekte auf den eigenen Server bringen. vscode-frei, testbar.
//
// ── Warum (26.12.2026) ───────────────────────────────────────────────────────
//
// Gemessen: Ein Projekt, das 0.14.6 eingerichtet hatte, behielt nach dem Update seine alten
// Hook-Skripte. Darin stand keine Adresse, also gingen jeder Prompt und der API-Schluessel
// eines eigenen Servers weiter an api.cachly.dev. Aufgefrischt wurde nur das Hook-Buendel.
//
// Jetzt geht die Erweiterung beim Start, nach jeder Aenderung der Einstellungen und nach dem
// Einrichten durch die Dateien, die ohne sie laufen, und traegt den Server nach. Was dabei in
// die Datei kommt, steht in eigenerServer.ts.
//
// ── Welche Dateien uns gehoeren ──────────────────────────────────────────────
//
// Die das Brain dieses Projekts nennen, und die mit dem Schluessel dieser Erweiterung senden
// (er steht in der Datei oder im Heimordner). Alles andere gehoert zu einem anderen Konto und
// bleibt, wie es ist. Dieselbe Regel gilt in JetBrains (HookAdresse.kt).

import * as fs from 'fs';
import * as path from 'path';
import { schluesselImGitHook, schluesselImHookSkript } from './altbestand';
import { HOOK_BUENDEL } from './ambient';
import { ersetzeDatei } from './dateiErsetzen';
import { gehtAnCachly, neueAdresse, setzeInCi, setzeInHook, setzeInMcpDatei } from './eigenerServer';
import { gitConfigPfad } from './gitHost';
import type { ServerAdresse } from './serverAdresse';

type Log = (message: string, ...details: unknown[]) => void;

export interface NachzugEingabe {
  /** Projektordner: Arbeitsordner und Git-Wurzeln. Doppelte sind egal. */
  ordner: string[];
  server: ServerAdresse;
  /** Die Brains, die diese Erweiterung fuer den Ordner kennt; ohne Ordner: fuer Dateien ausserhalb. */
  instanzen: (ordner?: string) => readonly string[];
  /** Der Schluessel der Erweiterung (cachly.apiKey), oder ''. */
  eigenerSchluessel: string;
  /** Der Schluessel im Heimordner: Mit ihm senden Hooks und MCP-Server. */
  heimSchluessel?: string;
  /** MCP-Dateien ausserhalb des Projekts, die dieser Editor liest (Cursor, Windsurf). */
  weitereMcpDateien?: string[];
  log?: Log;
}

export interface NachzugErgebnis {
  /** Geaendert; vorher waere es an api.cachly.dev gegangen. */
  umgestellt: string[];
  /** Geaendert; auch vorher ging es nicht dorthin. */
  angepasst: string[];
  /** Muesste geaendert werden, ging aber nicht (Kommentare in der Datei, schreibgeschuetzt). */
  offen: string[];
}

/** Hier legen die Erweiterung (.claude, .github) und `npx … setup` Hook-Skripte ab. */
const EDITOR_ORDNER = ['.claude', '.github', '.cursor', '.codex', '.gemini', '.agents', '.grok'];
const MCP_DATEIEN = [
  '.mcp.json', '.vscode/mcp.json', '.cursor/mcp.json', '.windsurf/mcp.json', '.gemini/settings.json', '.agents/mcp_config.json',
];

async function dateienIn(ordner: string, muster: RegExp): Promise<string[]> {
  const namen = await fs.promises.readdir(ordner).catch(() => [] as string[]);
  return namen.filter((n) => muster.test(n)).map((n) => path.join(ordner, n));
}

/** Wo Git die Hooks sucht: im Git-Ordner (auch dem eines Arbeitsbaums), unter core.hooksPath, bei Husky. */
async function gitHooks(ordner: string): Promise<string[]> {
  const orte = [path.join(ordner, '.husky')];
  try {
    const config = await gitConfigPfad(ordner);
    orte.push(path.join(path.dirname(config), 'hooks'));
    const eigener = /^\s*hooksPath\s*=\s*"?(.+?)"?\s*$/im.exec(await fs.promises.readFile(config, 'utf8'))?.[1];
    if (eigener) orte.push(path.resolve(ordner, eigener));
  } catch { /* kein Git */ }
  return [...new Set(orte)].map((o) => path.join(o, 'post-commit'));
}

type Aenderung = { text: string; gingAnCachly: boolean } | 'offen' | undefined;

/** Traegt den Server in alles ein, was uns gehoert. Rein lokal, wirft nie, aendert beim zweiten Mal nichts. */
export async function zieheServerNach(e: NachzugEingabe): Promise<NachzugErgebnis> {
  const log = e.log ?? (() => undefined);
  const ergebnis: NachzugErgebnis = { umgestellt: [], angepasst: [], offen: [] };
  const eigener = e.eigenerSchluessel.trim();

  const bearbeite = async (datei: string, aendere: (text: string) => Aenderung): Promise<void> => {
    let neu: Aenderung;
    try {
      neu = aendere(await fs.promises.readFile(datei, 'utf8'));
    } catch {
      return; // die Datei gibt es hier nicht
    }
    if (!neu) return;
    if (neu !== 'offen') {
      try {
        await ersetzeDatei(datei, neu.text);
        (neu.gingAnCachly ? ergebnis.umgestellt : ergebnis.angepasst).push(datei);
        return;
      } catch (err) {
        log('server address not written', datei, (err as Error).message);
      }
    }
    ergebnis.offen.push(datei);
  };

  const mcp = (datei: string, unseres: (instanz?: string, schluessel?: string) => boolean): Promise<void> =>
    bearbeite(datei, (text) => {
      const r = setzeInMcpDatei(text, e.server, unseres);
      return r.art === 'geaendert' ? r : r.art === 'offen' ? 'offen' : undefined;
    });

  /** Welche Dateien uns gehoeren: siehe oben. */
  const unseresIn = (instanzen: readonly string[]) => (instanz?: string, schluessel?: string): boolean =>
    (!!instanz && instanzen.includes(instanz)) || (!!eigener && (schluessel ?? e.heimSchluessel) === eigener);

  for (const ordner of new Set(e.ordner.map((o) => path.resolve(o)))) {
    const instanzen = e.instanzen(ordner);
    const unseres = unseresIn(instanzen);

    const hooks: string[] = [];
    for (const o of EDITOR_ORDNER) hooks.push(...(await dateienIn(path.join(ordner, o, 'hooks'), /^cachly-ambient-.+\.(?:mjs|sh)$/)));
    for (const datei of [...hooks.filter((d) => path.basename(d) !== HOOK_BUENDEL), ...(await gitHooks(ordner))]) {
      await bearbeite(datei, (text) => {
        const schluessel = schluesselImHookSkript(text).schluessel ?? schluesselImGitHook(text).schluessel;
        let gingAnCachly = false;
        const neu = setzeInHook(text, (alt, instanz) => {
          const adresse = unseres(instanz, schluessel) ? neueAdresse(alt, e.server) : alt;
          if (adresse !== alt && gehtAnCachly(alt)) gingAnCachly = true;
          return adresse;
        });
        return neu === text ? undefined : { text: neu, gingAnCachly };
      });
    }

    for (const datei of MCP_DATEIEN) await mcp(path.join(ordner, datei), unseres);

    // CI-Dateien laufen bei GitHub und GitLab mit einem Schluessel, den wir nicht sehen: Es zaehlt nur das Brain.
    if (e.server.art !== 'eigen') continue;
    const { url } = e.server;
    for (const datei of [...(await dateienIn(path.join(ordner, '.github', 'workflows'), /\.ya?ml$/i)), path.join(ordner, '.gitlab-ci.yml')]) {
      await bearbeite(datei, (text) => {
        const neu = setzeInCi(text, url, (instanz) => instanzen.includes(instanz));
        return neu === text ? undefined : { text: neu, gingAnCachly: true };
      });
    }
  }

  for (const datei of e.weitereMcpDateien ?? []) await mcp(datei, unseresIn(e.instanzen()));
  return ergebnis;
}

const HOECHSTENS_ORTE = 6;

/** Fuer die Meldung: im offenen Projekt relativ, sonst der ganze Pfad. Die Skripte eines Ordners zaehlen als ein Ort. */
function orte(dateien: string[], offeneOrdner: string[]): string {
  const kurz = dateien.map((datei) => {
    const wurzel = offeneOrdner.filter((o) => datei.startsWith(o + path.sep)).sort((a, b) => b.length - a.length)[0];
    return (wurzel ? path.relative(wurzel, datei) : datei).replace(/\\/g, '/').replace(/\/cachly-ambient-[^/]+$/, '');
  });
  const alle = [...new Set(kurz)];
  const rest = alle.length - HOECHSTENS_ORTE;
  return alle.slice(0, HOECHSTENS_ORTE).join(', ') + (rest > 0 ? ` and ${rest} more` : '');
}

/** Was der Mensch danach liest; '' heisst: Es ging nichts an api.cachly.dev, also keine Meldung. */
export function nachzugText(server: ServerAdresse, e: NachzugErgebnis, offeneOrdner: string[]): string {
  if (server.art === 'standard' || (e.umgestellt.length === 0 && e.offen.length === 0)) return '';
  const eigen = server.art === 'eigen';
  const umgestellt = orte(e.umgestellt, offeneOrdner);
  return [
    `Some project files did not use ${eigen ? `your server ${server.url}` : 'the server from "cachly.apiUrl"'}. Your prompts and your API key could go to api.cachly.dev.`,
    ...(!umgestellt ? [] : eigen ? [`Fixed in ${umgestellt}. If these files are in Git, commit the change.`]
      : [`Stopped in ${umgestellt} until the address is right.`]),
    ...(e.offen.length ? [`cachly could not safely change ${orte(e.offen, offeneOrdner)}. Please set CACHLY_API_URL to your server there.`] : []),
    'To be safe, create a new API key on your server.',
  ].join(' ');
}
