// Wache vor dem Speichern, Senden und Anzeigen: Zugangsdaten werden geschwaerzt, versteckte Zeichen
// entfernt. Ohne Netz, ohne `vscode`, damit jeder Weg der Erweiterung sie nutzen kann.
//
// Geschwaerzt statt abgewiesen, wie beim MCP-Server (sdk/mcp/src/geheimnis-filter.ts): Die Lektion bleibt
// brauchbar, der Wert verlaesst den Rechner nicht. Gemeldet wird nur die ART eines Fundes, nie der Wert.
//
// Die Regeln der Regeldatei-Pruefung stehen weiter in regeln/audit-rules.cjs (Kopie des Pakets).

export const GESCHWAERZT = '[REDACTED]';

const ZEICHEN_VERSTECKT = 'hidden characters';

// Tag-Block, BiDi-Steuerzeichen (Einbettung, Override, Isolate), Nullbreite, Wortverbinder, BOM.
const VERSTECKT_RE = /[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069\u200B-\u200D\u2060\uFEFF]/u;

// Die drei Flaggen (England, Schottland, Wales), die aus Tag-Zeichen bestehen. Nur sie bleiben stehen:
// Jede andere Folge von Tag-Zeichen koennte versteckten Text tragen.
const FLAGGE = '\\u{1F3F4}(?:\\u{E0067}\\u{E0062}(?:\\u{E0065}\\u{E006E}\\u{E0067}|\\u{E0073}\\u{E0063}\\u{E0074}'
  + '|\\u{E0077}\\u{E006C}\\u{E0073})\\u{E007F})';

// ZWJ und ZWNJ gehoeren zu Emoji-Folgen und zu Schriften wie Persisch oder Hindi. Sie bleiben nur, wenn
// beide Nachbarn keine ASCII-Zeichen sind und Buchstabe, Zeichen oder Emoji sind.
const NACHBAR = '(?![\\x00-\\x7F])[\\p{L}\\p{M}\\p{Extended_Pictographic}\\p{Emoji_Modifier}\\uFE0F]';
const VERBINDER = `(?<=${NACHBAR})[\\u200C\\u200D](?=${NACHBAR})`;

const BEHALTEN_ODER_WEG = new RegExp(`(${FLAGGE}|${VERBINDER})|${VERSTECKT_RE.source}`, 'gu');

/** Entfernt versteckte Zeichen; Emoji-Folgen, Flaggen und Schriftverbinder bleiben heil. */
export function ohneUnsichtbare(text: string): string {
  return text.replace(BEHALTEN_ODER_WEG, (_treffer: string, behalten?: string) => behalten ?? '');
}

// Weitere Formatzeichen, die einen Schluessel fuer die Mustersuche zerteilen koennten.
const FORMATZEICHEN_RE = /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFE00-\uFE0F\uFEFF\u{E0000}-\u{E007F}]/gu;

/** Jedes Formatzeichen weg, auch in Emoji. Nur zum Suchen, nicht zum Speichern. */
export const ohneFormatzeichen = (text: string): string => text.replace(FORMATZEICHEN_RE, '');

export interface GeheimnisMuster {
  art: string;
  /** Regelnummer, unter der die Regeldatei-Pruefung diese Art ebenfalls meldet. */
  regel?: 'SEC-002' | 'SEC-003' | 'SEC-005' | 'SEC-008';
  re: RegExp;
  /** Gruppe, die geschwaerzt wird; sie steht am Ende des Treffers. Ohne Angabe der ganze Treffer. */
  gruppe?: number;
  /** Steht wie ein Geheimnis da, ist aber keins. */
  ausser?: (wert: string) => boolean;
}

// Beispielwerte aus Anleitungen: `ghp_xxxxxxxxxxxxxxxx`. Zwoelf X in Folge hat kein echter Schluessel.
const PLATZHALTER = /x{12,}/i;
const HAT_ZIFFER = (w: string) => /\d/.test(w);
const GEMISCHT = (w: string) => /\d/.test(w) && /[A-Za-z]/.test(w);
// Variablenname oder Ausdruck im Code statt eines Werts: `PULS_PASSWORD`, `process.env.X`,
// `config.apiKey`, `Promise<string>`, `readPasswordFromVault`.
const VERWEIS = (w: string) =>
  /^[A-Z][A-Z0-9_]{2,}$/.test(w) || /environ|process\.env|secrets\./i.test(w)
  || (!/\d/.test(w) && (/[.<([]/.test(w) || /^[a-z]+(?:[A-Z][a-z]+)+$/.test(w)));

export const GEHEIMNIS_MUSTER: readonly GeheimnisMuster[] = [
  // Ohne END-Zeile (abgeschnitten eingefuegt) wird bis zum Ende geschwaerzt.
  {
    art: 'private key',
    regel: 'SEC-005',
    re: /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g,
  },
  {
    art: 'cachly key',
    regel: 'SEC-008',
    re: /(?<![A-Za-z0-9])cky_[a-z]{2,10}_[A-Za-z0-9]{8,}/g,
    // Unter 16 Zeichen nur mit Ziffer: `cky_live_abcdefgh` in einer Anleitung ist kein Schluessel.
    ausser: (w) => {
      const wert = w.replace(/^cky_[a-z]+_/, '');
      return wert.length < 16 && !HAT_ZIFFER(wert);
    },
  },
  {
    art: 'API key',
    regel: 'SEC-003',
    re: /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/g,
    // Ohne bekannte Vorsilbe braucht es ein langes Stueck ohne Trennzeichen: `sk-loading-spinner-2` ist keiner.
    ausser: (w) => !HAT_ZIFFER(w) || !(/^sk-(?:ant|proj|svcacct|admin|or)-/.test(w) || /[A-Za-z0-9]{16}/.test(w)),
  },
  {
    art: 'GitHub token',
    regel: 'SEC-002',
    re: /(?<![A-Za-z0-9])(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,})/g,
  },
  { art: 'Stripe key', re: /(?<![A-Za-z0-9])[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/g },
  { art: 'AWS access key', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { art: 'GitLab token', re: /\bglpat-[A-Za-z0-9_-]{20,}/g },
  { art: 'Slack token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { art: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}/g },
  { art: 'package registry token', re: /\b(?:npm_[A-Za-z0-9]{20,}|pypi-[A-Za-z0-9_-]{24,})/g },
  { art: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,2000}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  {
    art: 'bearer token',
    re: /\b(?:Bearer|Token)[ \t]+((?![$<{[])[A-Za-z0-9._~+/-]{20,}=*)/gi,
    gruppe: 1,
    ausser: (w) => !GEMISCHT(w),
  },
  {
    art: 'password in URL',
    // Schema begrenzt, damit lange Zeichenketten nicht quadratisch kosten. Test-Datenbanken auf dem
    // eigenen Rechner sind Teil der Anleitung.
    re: /[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:/@"'`]*:((?![$<{[])[^\s/@"'`]{4,})@(?!(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])[:/\s])/gi,
    gruppe: 1,
    ausser: (w) => /^(?:pass|password|passwort)$/i.test(w),
  },
  {
    art: 'password or secret assignment',
    re: /(?:password|passwort|passwd|secret|client[_-]?secret|api[_-]?key|access[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|secret[_-]?key|signing[_-]?key)["']?[ \t]*[:=][ \t]*["']?((?![$<{%[])[^\s"'`,;)]{8,})/gi,
    gruppe: 1,
    ausser: VERWEIS,
  },
  // `token:` allein ist oft ein Typname: erst mit Ziffer und Buchstabe ein Wert.
  {
    art: 'token assignment',
    re: /token["']?[ \t]*[:=][ \t]*["']?((?![$<{%[])[^\s"'`,;)]{12,})/gi,
    gruppe: 1,
    ausser: (w) => VERWEIS(w) || !GEMISCHT(w),
  },
];

export interface Schwaerzung {
  text: string;
  /** Arten der Funde, nie Werte. */
  arten: string[];
}

function ersetze(text: string): Schwaerzung {
  let t = text;
  const arten: string[] = [];
  for (const m of GEHEIMNIS_MUSTER) {
    t = t.replace(m.re, (treffer: string, ...gruppen: unknown[]) => {
      const wert = m.gruppe === undefined ? treffer : gruppen[m.gruppe - 1];
      if (typeof wert !== 'string' || wert.includes(GESCHWAERZT) || PLATZHALTER.test(wert) || m.ausser?.(wert)) return treffer;
      arten.push(m.art);
      // Das LETZTE Vorkommen: bei `user1234:user1234@host` ist es das Passwort.
      return m.gruppe === undefined
        ? GESCHWAERZT
        : treffer.slice(0, treffer.lastIndexOf(wert)) + GESCHWAERZT + treffer.slice(treffer.lastIndexOf(wert) + wert.length);
    });
  }
  return { text: t, arten };
}

/**
 * Entfernt versteckte Zeichen und schwaerzt Zugangsdaten. Immer VOR dem Kuerzen aufrufen: Ein
 * abgeschnittener Schluessel passt auf kein Muster mehr.
 */
export function schwaerze(text: string): Schwaerzung {
  const sichtbar = ohneUnsichtbare(text);
  const versteckt = sichtbar === text ? [] : [ZEICHEN_VERSTECKT];
  const erst = ersetze(sichtbar);
  const nackt = ohneFormatzeichen(erst.text);
  if (nackt !== erst.text) {
    const zweit = ersetze(nackt);
    if (zweit.arten.length) return { text: zweit.text, arten: [...versteckt, ...erst.arten, ...zweit.arten] };
  }
  return { text: erst.text, arten: [...versteckt, ...erst.arten] };
}

export const saeubere = (text: string): string => schwaerze(text).text;

/** Alle Zeichenketten eines Rumpfs, auch in Listen und verschachtelten Feldern. Das Original bleibt. */
export function saeubereWerte<T>(wert: T): { wert: T; arten: string[] } {
  const arten = new Set<string>();
  const gehe = (w: unknown): unknown => {
    if (typeof w === 'string') {
      const s = schwaerze(w);
      s.arten.forEach((a) => arten.add(a));
      return s.text;
    }
    if (Array.isArray(w)) return w.map(gehe);
    if (w && typeof w === 'object') return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, gehe(v)]));
    return w;
  };
  return { wert: gehe(wert) as T, arten: [...arten] };
}
