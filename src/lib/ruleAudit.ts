// Lokaler Pruefer fuer KI-Regeldateien (CLAUDE.md, .cursorrules, AGENTS.md, ...): ohne Netz, ohne Anmeldung.
//
// Die Regeln kommen aus @cachly-dev/audit-rules, nicht aus einem Nachbau. regeln/audit-rules.cjs ist eine
// mechanische Kopie des Pakets (scripts/regeln-kopieren.mjs, Waechter src/lib/regeln.test.ts). So meldet die
// IDE fuer dieselbe Datei dieselben Regelnummern wie `npx -y @cachly-dev/audit-rules`.
// Hier steht nur die Uebersetzung Befund -> Stelle im Editor.

import * as path from 'path';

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

// Unsichtbare Zeichen fuer die Schnellkorrektur von INJ-004: Tag-Block, BiDi-Steuerzeichen, Nullbreite, Wortverbinder.
const STRIP_INVISIBLE_RE = /[\u{E0000}-\u{E007F}\u202A-\u202E\u2066-\u2069\u200B-\u200D\u2060\uFEFF]/gu;

export function stripInvisibleUnicode(line: string): string {
  return line.replace(STRIP_INVISIBLE_RE, '');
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
  return befunde.map((b) => {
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
