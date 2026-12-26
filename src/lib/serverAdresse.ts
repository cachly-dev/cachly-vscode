// Wohin Schluessel und Prompts gehen: die EINE Stelle, die `cachly.apiUrl` deutet.
// vscode-frei, testbar.
//
// ── Warum (26.12.2026) ───────────────────────────────────────────────────────
//
// Bis 0.14.6 fiel eine Adresse, mit der die Erweiterung nichts anfangen konnte, still auf
// api.cachly.dev zurueck: http:// im eigenen Netz, ein Tippfehler, ein vergessenes https://.
// Wer einen eigenen Server betreibt, schickte so Schluessel und Prompts an cachly, und
// nirgends stand es.
//
// Jetzt gibt es drei Faelle, und nur der erste fuehrt zu api.cachly.dev:
//   standard     nichts eingetragen, oder die Adresse von cachly selbst
//   eigen        ein brauchbarer eigener Server: alles geht dorthin und nur dorthin
//   unbrauchbar  etwas anderes: es wird nichts gesendet, und die Erweiterung sagt es

import { BlockList, isIP } from 'net';
import { DEFAULT_API_URL, ohneKommentare } from './config';

/**
 * Steht ueberall, wo sonst die Adresse stuende, wenn die eingetragene unbrauchbar ist.
 * Dorthin kann niemand senden: die Erweiterung nicht (transport in extension.ts) und
 * auch kein Hook und kein MCP-Server (`fetch` kennt das Schema nicht).
 *
 * Bewusst nicht leer: Ein leeres CACHLY_API_URL gilt den Hooks als "nicht gesetzt", und
 * sie naehmen api.cachly.dev. Bewusst fest: Sonst kaeme in eine Projektdatei, was jemand
 * versehentlich in das Feld gesetzt hat, im schlimmsten Fall sein Schluessel.
 */
export const GESPERRTE_ADRESSE = 'invalid-address:check-cachly.apiUrl';

/** `nur-im-projekt`: Der Mensch hat nichts eingestellt, aber sein Projekt nennt einen eigenen Server. */
export type AdressGrund = 'kein-https' | 'keine-adresse' | 'nur-im-projekt';

export type ServerAdresse =
  | { art: 'standard'; url: string }
  | { art: 'eigen'; url: string }
  | { art: 'unbrauchbar'; url: string; grund: AdressGrund };

const PRIVATE_NETZE = new BlockList();
for (const [netz, laenge] of [
  ['0.0.0.0', 8], ['127.0.0.0', 8],
  ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16],
  ['169.254.0.0', 16],
  ['100.64.0.0', 10], // Tailscale und andere VPN
] as const) PRIVATE_NETZE.addSubnet(netz, laenge, 'ipv4');
for (const [netz, laenge] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]] as const) {
  PRIVATE_NETZE.addSubnet(netz, laenge, 'ipv6');
}

/** Endungen, die es im oeffentlichen Netz nicht gibt. */
const PRIVATE_ENDUNG = /\.(?:localhost|local|localdomain|lan|internal|intranet|intern|home|home\.arpa|corp|private|test)$/;

/** Ist das ein Rechner auf diesem Geraet oder im eigenen Netz? `rechner` kommt aus `URL.hostname`. */
export function istPrivaterRechner(rechner: string): boolean {
  const name = rechner.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  const fassung = isIP(name);
  if (fassung) return PRIVATE_NETZE.check(name, fassung === 6 ? 'ipv6' : 'ipv4');
  // Ein Name ohne Punkt (`brain`, `localhost`) laesst sich nur im eigenen Netz aufloesen.
  return name !== '' && (!name.includes('.') || PRIVATE_ENDUNG.test(name));
}

/**
 * Deutet den Eintrag aus `cachly.apiUrl`.
 *
 * Eine eigene Adresse kommt ohne Anmeldedaten, Anfrage und Schraegstrich am Ende zurueck:
 * Sie steht spaeter in Projektdateien, und die werden oft eingecheckt.
 *
 * `http://` geht nur im eigenen Netz. Im Internet laege der Schluessel offen.
 */
export function leseServerAdresse(eintrag: unknown): ServerAdresse {
  if (eintrag === undefined || eintrag === null || (typeof eintrag === 'string' && !eintrag.trim())) {
    return { art: 'standard', url: DEFAULT_API_URL };
  }
  const unbrauchbar = (grund: AdressGrund): ServerAdresse => ({ art: 'unbrauchbar', url: GESPERRTE_ADRESSE, grund });
  if (typeof eintrag !== 'string') return unbrauchbar('keine-adresse');
  let u: URL;
  try {
    u = new URL(eintrag.trim());
  } catch {
    return unbrauchbar('keine-adresse');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return unbrauchbar('keine-adresse');
  if (u.hostname.replace(/\.$/, '') === new URL(DEFAULT_API_URL).hostname) return { art: 'standard', url: DEFAULT_API_URL };
  if (u.protocol === 'http:' && !istPrivaterRechner(u.hostname)) return unbrauchbar('kein-https');
  return { art: 'eigen', url: (u.origin + u.pathname).replace(/\/+$/, '') };
}

/**
 * Nennt dieser Einstellungstext einen eigenen Server? Gemeint sind Dateien, aus denen VS Code die
 * Adresse nicht liest: `.vscode/settings.json`, `*.code-workspace`, die Einstellungen eines Containers.
 *
 * Bis 0.14.2 galten sie. Seit 0.14.3 zaehlt nur die Benutzer-Einstellung, damit ein geklontes
 * Repository den Schluessel nicht umleiten kann. Wer die Adresse im Projekt stehen hatte, war damit
 * still bei api.cachly.dev. Uebernehmen duerfen wir sie weiterhin nicht, uebergehen auch nicht.
 *
 * Kein JSON.parse: VS Code liest die Datei auch, wenn darin ein Komma fehlt.
 */
export function nenntEigenenServer(text: string): boolean {
  const eintrag = /"cachly\.apiUrl"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(ohneKommentare(text).ohne)?.[1];
  return leseServerAdresse(eintrag).art !== 'standard';
}

/** Der Knopf an jeder Meldung zu einer unbrauchbaren Adresse. */
export const ADRESSE_KNOPF = 'Open settings';
/** Nur bei `nur-im-projekt`: Der Mensch bleibt bewusst bei cachly. */
export const CLOUD_KNOPF = 'Use cachly cloud';

/**
 * Was der Mensch dazu liest. Der Eintrag selbst steht nicht im Text: Er landet auch im
 * Protokoll und im Chat, und in das Feld geraet manchmal ein Schluessel.
 */
export function adressHinweis(grund: AdressGrund): string {
  if (grund === 'nur-im-projekt') {
    return 'This project or its container names its own cachly server in "cachly.apiUrl". cachly takes the address only from '
      + 'your user settings, so that a cloned repository cannot redirect your API key. Until you decide, cachly sends nothing. '
      + 'If you trust the server, enter its address in your user settings.';
  }
  const was = grund === 'kein-https'
    ? 'The server address in your setting "cachly.apiUrl" starts with http://. That works only for localhost and private networks, because your API key would travel unencrypted.'
    : 'The server address in your setting "cachly.apiUrl" is not usable. It has to start with https:// (http:// works for localhost and private networks).';
  return `${was} Until you fix it, cachly sends nothing. To use the cachly cloud, clear the setting.`;
}
