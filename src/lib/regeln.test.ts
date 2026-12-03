import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error Skript ohne Typen; getestet wird nur die Umwandlung.
import { zuCommonJs } from '../../scripts/regeln-kopieren.mjs';
// @ts-expect-error Skript ohne Typen.
import { ZIEL, EINGABEN, alsJson, befundeFuer, faelleErzeugen } from '../../scripts/regel-faelle.mjs';

/**
 * Waechter: regeln/audit-rules.cjs ist eine mechanische Kopie von @cachly-dev/audit-rules.
 * Weicht sie ab, ist sie von Hand geaendert oder das Paket wurde ohne `npm run regeln:sync` angehoben.
 */
const WURZEL = resolve(__dirname, '..', '..');
const KOPIE = join(WURZEL, 'regeln', 'audit-rules.cjs');

function quelle(): { text: string; version: string } | null {
  try {
    const pfad = createRequire(join(WURZEL, 'package.json')).resolve('@cachly-dev/audit-rules/rules');
    const version = JSON.parse(readFileSync(join(dirname(pfad), '..', 'package.json'), 'utf8')).version;
    return { text: readFileSync(pfad, 'utf8'), version };
  } catch {
    return null;
  }
}

describe('regeln/audit-rules.cjs', () => {
  it('liegt im Paket und laedt checkFileContent', () => {
    expect(existsSync(KOPIE)).toBe(true);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const regeln = require(KOPIE);
    expect(typeof regeln.checkFileContent).toBe('function');
    expect(Object.keys(regeln.RULE_CATALOG).length).toBeGreaterThanOrEqual(17);
  });

  it('passt Wort fuer Wort zur installierten Paketfassung', () => {
    const q = quelle();
    if (!q) return; // ohne npm ci (oeffentlicher Spiegel) bleibt die eingecheckte Kopie
    expect(readFileSync(KOPIE, 'utf8')).toBe(zuCommonJs(q.text, q.version));
  });

  it('nimmt die Paketversion aus package.json, nicht von Hand', () => {
    const paket = JSON.parse(readFileSync(join(WURZEL, 'package.json'), 'utf8'));
    const soll = paket.devDependencies['@cachly-dev/audit-rules'];
    expect(soll).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readFileSync(KOPIE, 'utf8')).toContain(`@cachly-dev/audit-rules@${soll} `);
  });
});

/**
 * Waechter fuer IntelliJ: Die Kotlin-Fassung (AuditRegeln.kt) wird gegen faelle.json geprueft.
 * Passt faelle.json nicht mehr zur Kopie, prueft IntelliJ gegen einen alten Stand.
 */
describe('Prueffaelle fuer IntelliJ (faelle.json)', () => {
  it('stimmen mit dem ueberein, was die Kopie heute meldet', () => {
    if (!existsSync(ZIEL)) return; // oeffentlicher Spiegel ohne sdk/intellij
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const regeln = require(KOPIE);
    const version = readFileSync(KOPIE, 'utf8').match(/@cachly-dev\/audit-rules@(\d+\.\d+\.\d+)/)?.[1];
    expect(readFileSync(ZIEL, 'utf8')).toBe(alsJson(faelleErzeugen(regeln, version)));
  });

  it('decken jede Regel ab, die eine einzelne Datei betrifft', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const regeln = require(KOPIE);
    const gemeldet = new Set(EINGABEN.flatMap((f: unknown) => befundeFuer(regeln, f).map((b: { ruleId: string }) => b.ruleId)));
    // HYG-002 vergleicht mehrere Dateien und laeuft nur im CLI, nicht in checkFileContent.
    const fehlend = Object.keys(regeln.RULE_CATALOG).filter((id) => id !== 'HYG-002' && !gemeldet.has(id));
    expect(fehlend).toEqual([]);
  });
});
