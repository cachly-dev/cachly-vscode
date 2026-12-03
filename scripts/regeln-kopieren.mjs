#!/usr/bin/env node
/**
 * Holt die Regeln von @cachly-dev/audit-rules in die Erweiterung.
 *
 *   node_modules/@cachly-dev/audit-rules/src/rules.mjs   Quelle (Paket, feste Version in package.json)
 *   sdk/vscode/regeln/audit-rules.cjs                     Kopie als CommonJS, die ins VSIX kommt
 *
 * Warum eine Kopie: Die Erweiterung wird nur mit tsc gebaut und mit
 * `vsce package --no-dependencies` verpackt, node_modules kommt also nicht ins
 * VSIX. Und das Paket ist reines ESM, die Erweiterung CommonJS.
 *
 * Warum kein Nachbau: Ein abgeschriebener Regelsatz weicht ab (03.12.2026: 13
 * statt 17 Regeln, SEC-005 umgedeutet). Die Kopie entsteht mechanisch, und der
 * Waechter src/lib/regeln.test.ts prueft, dass sie zur Quelle passt.
 *
 * Aufruf (aus sdk/vscode):
 *   npm run regeln:sync      schreibt die Kopie
 *   npm run regeln:pruefen   meldet Abweichung, schreibt nicht (Exit 1)
 *
 * Fehlt das Paket (kein npm ci), bleibt die eingecheckte Kopie, wie sie ist.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = dirname(fileURLToPath(import.meta.url));
const WURZEL = resolve(HIER, '..');
const ZIEL = join(WURZEL, 'regeln', 'audit-rules.cjs');
const nurPruefen = process.argv.includes('--pruefen');

/** Wandelt rules.mjs (nur `export const|function`, keine Importe) in CommonJS um. */
export function zuCommonJs(quelle, version) {
  if (/^\s*import\s/m.test(quelle)) {
    throw new Error('rules.mjs hat Importe; die Umwandlung kennt nur eigenstaendige Dateien.');
  }
  const namen = [...quelle.matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
  if (namen.length === 0 || !namen.includes('checkFileContent')) {
    throw new Error('rules.mjs exportiert kein checkFileContent.');
  }
  const rumpf = quelle.replace(/^export (const|function) /gm, '$1 ');
  if (/^export\s/m.test(rumpf)) {
    throw new Error('rules.mjs hat eine Exportform, die die Umwandlung nicht kennt.');
  }
  return [
    `// Erzeugt aus @cachly-dev/audit-rules@${version} (src/rules.mjs) von scripts/regeln-kopieren.mjs.`,
    '// Nicht von Hand aendern: npm run regeln:sync. Lizenz: Apache-2.0 wie das Paket.',
    "'use strict';",
    rumpf.trimEnd(),
    '',
    `module.exports = { ${namen.join(', ')} };`,
    '',
  ].join('\n');
}

function quelleLesen() {
  const require = createRequire(join(WURZEL, 'package.json'));
  let pfad;
  try {
    pfad = require.resolve('@cachly-dev/audit-rules/rules');
  } catch {
    return null;
  }
  const paketJson = join(dirname(pfad), '..', 'package.json');
  const version = JSON.parse(readFileSync(paketJson, 'utf8')).version;
  return { text: readFileSync(pfad, 'utf8'), version };
}

function main() {
  const q = quelleLesen();
  if (!q) {
    console.log('regeln-kopieren: @cachly-dev/audit-rules nicht installiert, eingecheckte Kopie bleibt.');
    return;
  }
  const soll = zuCommonJs(q.text, q.version);
  const ist = existsSync(ZIEL) ? readFileSync(ZIEL, 'utf8') : '';
  if (ist === soll) {
    console.log(`regeln-kopieren: Kopie passt zu audit-rules ${q.version}.`);
    return;
  }
  if (nurPruefen) {
    console.error(`regeln-kopieren: regeln/audit-rules.cjs passt nicht zu audit-rules ${q.version}. Abhilfe: npm run regeln:sync`);
    process.exit(1);
  }
  mkdirSync(dirname(ZIEL), { recursive: true });
  writeFileSync(ZIEL, soll);
  console.log(`regeln-kopieren: regeln/audit-rules.cjs aus audit-rules ${q.version} geschrieben.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
