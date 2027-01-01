// Lokaler Pruefer fuer KI-Regeldateien (CLAUDE.md, .cursorrules, AGENTS.md, ...): ohne Netz, ohne Anmeldung.
//
// Die Regeln kommen aus @cachly-dev/audit-rules, nicht aus einem Nachbau. regeln/audit-rules.cjs ist eine
// mechanische Kopie des Pakets (scripts/regeln-kopieren.mjs, Waechter src/lib/regeln.test.ts). So meldet die
// IDE fuer dieselbe Datei dieselben Regelnummern wie `npx -y @cachly-dev/audit-rules`.
// Hier steht die Uebersetzung Befund -> Stelle im Editor.
//
// Darueber hinaus meldet der Editor mehr als das Paket (ergaenzeBefunde), unter denselben Regelnummern:
//   - eine Zeile mit `audit-rules-ignore` wird vom Paket ganz uebersprungen, auch fuer ungenannte Regeln;
//   - Schluessel und Anweisungen, die versteckte Zeichen zerteilen;
//   - einzelne Nullbreite-Zeichen mitten in einem Wort;
//   - `sk-...` ohne bekannte Vorsilbe und `ENCRYPTED` / `PGP ... BLOCK` Schluesselkoepfe.

import * as path from 'path';
import { GEHEIMNIS_MUSTER, ohneFormatzeichen, ohneUnsichtbare, schwaerze } from './geheimnisWache';

export type AuditSeverity = 'error' | 'warning';

export interface RuleAuditFinding {
  ruleId: string;
  severity: AuditSeverity;
  line: number; // 0-based line index for VS Code Range
  column: number; // 0-based start column
  endColumn: number; // 0-based end column
  message: string;
  fixable?: 'strip-invisible';
}

/** Befund, wie checkFileContent ihn liefert (Zeile ab 1). */
interface PaketBefund {
  ruleId: string;
  severity: string;
  line: number;
  message: string;
}

interface AuditRegeln {
  RULE_CATALOG: Record<string, { name: string; help: string }>;
  checkFileContent(args: {
    relativePath: string;
    content: string;
    existingPathCheck: ((relPath: string) => boolean) | null;
  }): PaketBefund[];
  parseInlineIgnore(line: string): Set<string> | null;
}

// Pfad gilt fuer src/lib (Tests) und dist/lib (VSIX) gleich: zwei Ebenen hoch liegt regeln/.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const regeln: AuditRegeln = require('../../regeln/audit-rules.cjs');

const EXACT_RULE_NAMES = new Set([
  'claude.md',
  'claude.local.md',
  'agents.md',
  'agent.md',
  'gemini.md',
  'codex.md',
  '.cursorrules',
  '.windsurfrules',
  '.clinerules',
  'copilot-instructions.md',
  'skill.md',
]);

export function isAiRuleFile(filePath: string): boolean {
  const norm = filePath.replace(/\\/g, '/').toLowerCase();
  const base = path.posix.basename(norm);
  if (EXACT_RULE_NAMES.has(base)) return true;
  if (norm.includes('/.cursor/rules/') && (base.endsWith('.mdc') || base.endsWith('.md'))) return true;
  if (norm.includes('/.github/instructions/') && base.endsWith('.instructions.md')) return true;
  if (norm.includes('/.windsurf/rules/') && base.endsWith('.md')) return true;
  if (norm.includes('/.agents/skills/') && base.endsWith('.md')) return true;
  if (norm.includes('/.claude/rules/') && base.endsWith('.md')) return true;
  return false;
}

/** Fuer die Schnellkorrektur von INJ-004; Emoji-Folgen und Schriftverbinder bleiben heil. */
export function stripInvisibleUnicode(line: string): string {
  return ohneUnsichtbare(line);
}

// Nullbreite-Zeichen zwischen zwei ASCII-Buchstaben oder Ziffern: so wird ein Wort an Filtern vorbei zerteilt.
const NULLBREITE_IM_WORT_RE = /[A-Za-z0-9_][\u200B-\u200D\u2060\uFEFF]+[A-Za-z0-9_]/;
const AUSNAHME_RE = /audit-rules-ignore\s*:\s*[A-Z]{3}-\d{3}(?:\s*,\s*[A-Z]{3}-\d{3})*/gi;

const SCHLUESSEL_MELDUNG: Record<string, string> = {
  'SEC-002': 'GitHub token detected (value not shown).',
  'SEC-003': 'API key starting with "sk-" detected (value not shown).',
  'SEC-005': 'Private key block header detected.',
  'SEC-008': 'cachly API key detected (value not shown).',
};

/** Befunde, die das Paket nicht liefert. Zeile ab 1, wie beim Paket. */
function ergaenzeBefunde(lines: string[], relativePath: string, vorhanden: PaketBefund[]): PaketBefund[] {
  const gemeldet = new Set(vorhanden.map((b) => `${b.ruleId}:${b.line}`));
  const neu: PaketBefund[] = [];
  lines.forEach((zeile, i) => {
    const ausgenommen = new Set([
      ...(regeln.parseInlineIgnore(lines[i - 1] ?? '') ?? []),
      ...(regeln.parseInlineIgnore(zeile) ?? []),
    ]);
    const melde = (ruleId: string, severity: string, message: string) => {
      const marke = `${ruleId}:${i + 1}`;
      if (ausgenommen.has(ruleId) || gemeldet.has(marke)) return;
      gemeldet.add(marke);
      neu.push({ ruleId, severity, line: i + 1, message });
    };

    if (NULLBREITE_IM_WORT_RE.test(zeile)) {
      melde('INJ-004', 'warning', 'Zero-width character inside a word.');
    }

    // Noch einmal die Regeln des Pakets: ohne die Ausnahme selbst und ohne Formatzeichen.
    const ohneAusnahme = zeile.replace(AUSNAHME_RE, '');
    const nackt = ohneFormatzeichen(ohneAusnahme);
    const varianten = new Set<string>();
    if (ohneAusnahme !== zeile) varianten.add(ohneAusnahme);
    if (nackt !== zeile) varianten.add(nackt);
    for (const content of varianten) {
      for (const b of regeln.checkFileContent({ relativePath, content, existingPathCheck: null })) {
        // INJ-003 gilt dem ganzen Kommentar und laesst Ausnahme-Kommentare bewusst durch.
        if (/^(?:SEC|INJ)-/.test(b.ruleId) && b.ruleId !== 'INJ-003') melde(b.ruleId, b.severity, b.message);
      }
    }

    const { arten } = schwaerze(zeile);
    for (const m of GEHEIMNIS_MUSTER) {
      if (m.regel && arten.includes(m.art)) melde(m.regel, 'error', SCHLUESSEL_MELDUNG[m.regel]);
    }
  });
  return neu;
}

export interface ScanOptions {
  /** Prueft, ob ein im Text genannter Pfad existiert (REF-001, tote Pfade). */
  fileExists?: (relativePath: string) => boolean;
  /** Pfad der Datei relativ zum Projekt, z. B. CLAUDE.md; manche Regeln haengen am Dateinamen. */
  relativePath?: string;
}

export function scanRuleFileText(text: string, opts: ScanOptions = {}): RuleAuditFinding[] {
  const content = text.replace(/\r\n/g, '\n');
  const lines = content.split('\n');
  const befunde = regeln.checkFileContent({
    relativePath: (opts.relativePath ?? 'CLAUDE.md').replace(/\\/g, '/'),
    content,
    existingPathCheck: opts.fileExists ?? null,
  });
  const alle = [...befunde, ...ergaenzeBefunde(lines, opts.relativePath ?? 'CLAUDE.md', befunde)];
  return alle.map((b) => {
    const line = Math.min(Math.max(0, b.line - 1), Math.max(0, lines.length - 1));
    const text = lines[line] ?? '';
    const column = Math.max(0, text.search(/\S/));
    const finding: RuleAuditFinding = {
      ruleId: b.ruleId,
      severity: b.severity === 'error' ? 'error' : 'warning',
      line,
      column,
      endColumn: Math.max(column + 1, text.length),
      message: b.message,
    };
    if (b.ruleId === 'INJ-004') finding.fixable = 'strip-invisible';
    return finding;
  });
}

/** Kurzer Hilfetext zur Regel aus dem Paket, z. B. fuer den Tooltip. */
export function ruleHelp(ruleId: string): string | undefined {
  return regeln.RULE_CATALOG[ruleId]?.help;
}

/**
 * Text fuer die Schnellkorrektur "What <ID> means and how to fix it": Name und Hilfe aus dem Paket.
 * Ausser bei Schluesseln (SEC-*) steht dabei, wie man eine Zeile bewusst ausnimmt; ein Schluessel
 * gehoert entfernt und gesperrt, nicht ausgenommen.
 */
export function ruleExplanation(ruleId: string): string | undefined {
  const regel = regeln.RULE_CATALOG[ruleId];
  if (!regel) return undefined;
  const text = `${ruleId} ${regel.name}: ${regel.help}`;
  if (ruleId.startsWith('SEC-')) return text;
  return `${text} To keep a line on purpose, put <!-- audit-rules-ignore: ${ruleId} --> on the line above it.`;
}
