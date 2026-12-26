// Die Adresse des eigenen Servers in Dateien, die ohne die Erweiterung laufen: Hook-Skripte,
// Git-Hook, CI-Dateien, MCP-Eintraege. Nur Text, keine Dateizugriffe (die: serverNachziehen.ts).
//
// ── Warum (26.12.2026) ───────────────────────────────────────────────────────
//
// Keines dieser Programme sieht die Einstellung `cachly.apiUrl`. Steht in der Datei keine
// Adresse, nehmen sie die Vorgabe: api.cachly.dev. So gingen Prompts, Commits und der
// API-Schluessel eines eigenen Servers an cachly.
//
// ── Regeln ───────────────────────────────────────────────────────────────────
//
//   eigener Server      steht danach in der Datei
//   unbrauchbar         was zu cachly senden wuerde, sendet nichts mehr; ein anderer eigener
//                       Server bleibt stehen
//   Server von cachly   nur unsere Sperre kommt wieder heraus. Einen eigenen Server, den ein
//                       Kollege eingecheckt hat, nehmen wir nie heraus.
//
// Eine schon gesetzte Umgebungsvariable CACHLY_API_URL gewinnt immer, wie bei MCP und JetBrains.

import { apiZeile } from './ambient';
import { DEFAULT_API_URL, parseJsonc } from './config';
import { ersetzeStringWert } from './gitHost';
import { GESPERRTE_ADRESSE, leseServerAdresse, type ServerAdresse } from './serverAdresse';

/** Ginge eine Datei mit dieser Adresse zu api.cachly.dev? `undefined` heisst: Es steht keine da. */
export function gehtAnCachly(adresse: string | undefined): boolean {
  return leseServerAdresse(adresse).art === 'standard';
}

/** Die Adresse, die danach in der Datei stehen soll (Regeln oben); `undefined` heisst: keine. */
export function neueAdresse(alt: string | undefined, server: ServerAdresse): string | undefined {
  if (server.art === 'eigen') return leseServerAdresse(alt).url === server.url ? alt : server.url;
  if (server.art === 'unbrauchbar') return gehtAnCachly(alt) ? server.url : alt;
  return alt === GESPERRTE_ADRESSE ? undefined : alt;
}

// ── Hook-Skripte und Git-Hook ────────────────────────────────────────────────

// Die Zeile mit dem Brain und, falls vorhanden, gleich dahinter die mit der Adresse.
const KOPF_JS =
  /^(process\.env\.CACHLY_BRAIN_INSTANCE_ID = '((?:\\.|[^'\\\r\n])*)';(\r?\n))(?:process\.env\.CACHLY_API_URL \|\|= '((?:\\.|[^'\\\r\n])*)';\r?\n)?/gm;
/** `export …` schreiben VS Code und `setup`, `CLS_ID` (bis 0.9.6 `CACHLY_INSTANCE`) das JetBrains-Plugin. */
const KOPF_SH =
  /^((?:export CACHLY_BRAIN_INSTANCE_ID|CLS_ID|CACHLY_INSTANCE)="([^"\r\n]*)"(\r?\n))(?:\[ -n "\$\{CACHLY_API_URL:-\}" \] \|\| export CACHLY_API_URL='((?:[^'\r\n]|'\\'')*)'\r?\n)?/gm;

const shZeile = (adresse: string): string =>
  `[ -n "\${CACHLY_API_URL:-}" ] || export CACHLY_API_URL='${adresse.replace(/'/g, "'\\''")}'`;

/**
 * Setzt die Adresse in ein Hook-Skript oder den Git-Hook. `wunsch` bekommt je cachly-Block die
 * Adresse, die dort steht, und das Brain, und gibt die neue Adresse zurueck (`undefined`: keine).
 * Alles andere bleibt Zeichen fuer Zeichen; ein Text ohne cachly-Block kommt unveraendert zurueck.
 */
export function setzeInHook(text: string, wunsch: (alt: string | undefined, instanz: string) => string | undefined): string {
  const einsetzen = (zeile: (adresse: string) => string, klartext: (roh: string) => string) =>
    (ganz: string, kopf: string, instanz: string, ende: string, roh: string | undefined): string => {
      const alt = roh === undefined ? undefined : klartext(roh);
      const neu = wunsch(alt, instanz);
      if (neu === alt) return ganz;
      return neu === undefined ? kopf : kopf + zeile(neu) + ende;
    };
  return text
    .replace(KOPF_JS, einsetzen((a) => apiZeile(a).join(''), (r) => r.replace(/\\(.)/g, '$1')))
    .replace(KOPF_SH, einsetzen(shZeile, (r) => r.replace(/'\\''/g, "'")));
}

/** Die Adresse im ersten cachly-Block eines Hooks. */
export function adresseImHook(text: string): string | undefined {
  let gefunden: string | undefined;
  setzeInHook(text, (alt) => { gefunden ??= alt; return alt; });
  return gefunden;
}

/** Traegt das Brain in den Git-Hook ein, egal ob VS Code, `setup` oder JetBrains ihn geschrieben hat. */
export function setzeInstanzImGitHook(text: string, instanceId: string): string {
  return text.replace(/^(export CACHLY_BRAIN_INSTANCE_ID|CLS_ID|CACHLY_INSTANCE)="[^"\r\n]*"/gm, (_, name: string) => `${name}="${instanceId}"`);
}

// ── CI-Dateien ───────────────────────────────────────────────────────────────

const einzug = (zeile: string): number => zeile.length - zeile.trimStart().length;

/** Der ganze Schritt um die Zeile `uses:`: ab dem `-` davor, bis eine Zeile weiter links steht. */
function schrittUm(zeilen: string[], uses: number): [von: number, bis: number] {
  const spalte = zeilen[uses].indexOf('uses:');
  const dazu = (z: string): boolean => !z.trim() || z.trimStart().startsWith('#') || einzug(z) >= spalte;
  let von = uses;
  while (von > 0 && dazu(zeilen[von])) von--;
  let bis = uses + 1;
  while (bis < zeilen.length && dazu(zeilen[bis])) bis++;
  return [von, bis];
}

/**
 * Traegt den eigenen Server in eine CI-Datei ein: `api-url` fuer die GitHub-Action, CACHLY_API_URL
 * fuer die GitLab-Vorlage. Sonst senden beide den Schluessel und den Text des Pull Requests an
 * api.cachly.dev. Eine Adresse, die schon dasteht, bleibt.
 *
 * `api-key` zaehlt nur in einem Schritt mit `uses: cachly-dev/…`: Andere Actions nennen ihre
 * Eingabe ebenso. `gehoertUns` prueft das Brain, das in der Datei steht.
 */
export function setzeInCi(text: string, adresse: string, gehoertUns: (instanz: string) => boolean): string {
  const wert = `'${adresse.replace(/'/g, "''")}'`;
  const zeilen = text.split('\n');
  const dahinter = new Map<number, string>();
  const merke = (i: number, name: string): void => {
    const cr = zeilen[i].endsWith('\r') ? '\r' : '';
    dahinter.set(i, `${zeilen[i].slice(0, einzug(zeilen[i]))}${name}: ${wert}${cr}`);
  };

  zeilen.forEach((zeile, i) => {
    if (/^[ \t]*(?:-[ \t]+)?uses:[ \t]*["']?cachly-dev\//.test(zeile)) {
      const [von, bis] = schrittUm(zeilen, i);
      const schritt = zeilen.slice(von, bis);
      const instanz = schritt.map((z) => /^[ \t]*instance-id:[ \t]*["']?([A-Za-z0-9_-]+)["']?[ \t]*\r?$/.exec(z)?.[1]).find(Boolean);
      const key = schritt.findIndex((z) => /^[ \t]*api-key:/.test(z));
      if (key >= 0 && instanz && gehoertUns(instanz) && !schritt.some((z) => /^[ \t]*api-url:/.test(z))) merke(von + key, 'api-url');
    }
    const gitlab = /^[ \t]+CACHLY_INSTANCE_ID:[ \t]*["']?([A-Za-z0-9_-]+)["']?[ \t]*\r?$/.exec(zeile)?.[1];
    if (gitlab && gehoertUns(gitlab) && !/^[ \t]+CACHLY_API_URL:/m.test(text)) merke(i, 'CACHLY_API_URL');
  });
  if (dahinter.size === 0) return text;
  return zeilen.flatMap((z, i) => (dahinter.has(i) ? [z, dahinter.get(i) as string] : [z])).join('\n');
}

// ── MCP-Dateien ──────────────────────────────────────────────────────────────

export type McpAenderung =
  | { art: 'nichts' }
  | { art: 'geaendert'; text: string; gingAnCachly: boolean }
  /** Muesste geaendert werden, laesst sich aber nicht ohne Verlust umschreiben (Kommentare). */
  | { art: 'offen' };

const istObjekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const alsText = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
/** `${env:CACHLY_API_URL}` und Verwandte setzt der Editor ein. Den Wert kennen wir nicht. */
const istVerweis = (v: string | undefined): boolean => /\$\{[^}]+\}/.test(v ?? '');

/**
 * Setzt die Adresse im cachly-Eintrag einer MCP-Datei (`.mcp.json`, `.vscode/mcp.json`, …).
 * Nur im Eintrag, der einen lokalen Server startet: Wer selbst eine Adresse mit `url` eintraegt,
 * hat sich entschieden. `gehoertUns` bekommt das Brain und den Schluessel, falls sie dort stehen.
 */
export function setzeInMcpDatei(
  text: string,
  server: ServerAdresse,
  gehoertUns: (instanz: string | undefined, schluessel: string | undefined) => boolean,
): McpAenderung {
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const roh = text.slice(bom.length);
  let daten: Record<string, unknown>;
  try {
    daten = parseJsonc(roh);
  } catch {
    return { art: 'nichts' };
  }
  for (const gruppe of ['mcpServers', 'servers']) {
    const eintrag = istObjekt(daten) && istObjekt(daten[gruppe]) ? daten[gruppe].cachly : undefined;
    if (!istObjekt(eintrag) || typeof eintrag.command !== 'string') continue;
    const env = istObjekt(eintrag.env) ? eintrag.env : {};
    const alt = alsText(env.CACHLY_API_URL);
    const schluessel = [env.CACHLY_JWT, env.CACHLY_API_KEY].map(alsText).find((k) => k?.trim() && !istVerweis(k));
    if (istVerweis(alt) || !gehoertUns(alsText(env.CACHLY_BRAIN_INSTANCE_ID), schluessel)) continue;
    // Kommt unsere Sperre heraus, steht dort die Adresse von cachly, wie `.mcp.json` sie immer nennt.
    const neu = neueAdresse(alt, server) ?? (alt === undefined ? undefined : DEFAULT_API_URL);
    if (neu === undefined || neu === alt) continue;
    const gingAnCachly = gehtAnCachly(alt);

    // Steht die Adresse schon da, wird nur ihr Wert getauscht. Kommentare und Einrueckung bleiben.
    const getauscht = alt === undefined ? undefined : ersetzeStringWert(roh, 'CACHLY_API_URL', neu);
    if (getauscht !== undefined) return { art: 'geaendert', text: bom + getauscht, gingAnCachly };
    try {
      JSON.parse(roh);
    } catch {
      return { art: 'offen' };
    }
    eintrag.env = { ...env, CACHLY_API_URL: neu };
    const abstand = /^\{\r?\n([ \t]+)"/.exec(roh)?.[1] ?? 2;
    const ende = /\r?\n$/.exec(roh)?.[0] ?? '';
    const json = JSON.stringify(daten, null, abstand);
    return { art: 'geaendert', text: bom + (roh.includes('\r\n') ? json.replace(/\n/g, '\r\n') : json) + ende, gingAnCachly };
  }
  return { art: 'nichts' };
}
