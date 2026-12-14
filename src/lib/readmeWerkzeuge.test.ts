// Die Marktplatz-Seiten beider Plugins nennen, welche Werkzeuge die KI bekommt.
// Die Namen kommen aus dem MCP-Server (sdk/mcp/src/werkzeug-auswahl.ts), damit
// die Liste nicht still veraltet.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WURZEL = resolve(__dirname, '../../..');
const lies = (rel: string) => readFileSync(resolve(WURZEL, rel), 'utf8');

function kernwerkzeuge(): string[] {
  const quelle = lies('mcp/src/werkzeug-auswahl.ts');
  const block = quelle.slice(quelle.indexOf('export const KERNWERKZEUGE'));
  const liste = block.slice(0, block.indexOf('\n];'));
  return [...liste.matchAll(/^\s*'([a-z_]+)',/gm)].map((t) => t[1]!);
}

describe('READMEs der Plugins', () => {
  it('die Quelle liefert die Werkzeugliste', () => {
    expect(kernwerkzeuge().length).toBeGreaterThanOrEqual(27);
  });

  for (const datei of ['vscode/README.md', 'intellij/README.md']) {
    it(`${datei} nennt jedes Werkzeug und Hermes`, () => {
      const text = lies(datei);
      const fehlt = [...kernwerkzeuge(), 'cachly_tool'].filter((w) => !text.includes(`\`${w}\``));
      expect(fehlt).toEqual([]);
      expect(text).toContain('Hermes');
    });
  }
});
