// Fund (24.12.2026): Buendel, Hook-Skripte und .claude/settings.json wurden an Ort und
// Stelle geschrieben. Ein zweites Fenster oder ein laufender Hook las eine halbe Datei,
// und bei voller Platte waren die Einstellungen des Nutzers weg.
// Der harte Verweis zeigt, was ein Leser sieht, der die alte Datei offen hat.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ersetzeDatei } from './dateiErsetzen';
import { installiereAmbientHooks, installiereClsHook } from './projektHooks';

let wurzel: string;
let ordner: string;
beforeEach(() => {
  wurzel = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-ersetzen-'));
  ordner = path.join(wurzel, 'Müller', 'Projekt (1)');
  fs.mkdirSync(path.join(ordner, '.claude', 'hooks'), { recursive: true });
  fs.mkdirSync(path.join(ordner, '.git', 'hooks'), { recursive: true });
});
afterEach(() => { fs.rmSync(wurzel, { recursive: true, force: true }); });

describe('Projektdateien werden ersetzt, nicht ueberschrieben', () => {
  it('Buendel, settings.json und Git-Hook: ein offener Leser behaelt den alten Stand', async () => {
    const buendel = path.join(wurzel, 'neu.mjs');
    fs.writeFileSync(buendel, '// neu');
    const alt: [string, string][] = [
      ['.claude/hooks/cachly-ambient-einblendung.mjs', '// alt'],
      ['.claude/settings.json', '{"permissions":{"allow":["Bash(ls)"]}}'],
      ['.git/hooks/post-commit', '#!/bin/sh\necho eigener\n'],
    ];
    for (const [rel, text] of alt) {
      fs.writeFileSync(path.join(ordner, rel), text);
      fs.linkSync(path.join(ordner, rel), path.join(ordner, `${rel}.leser`));
    }
    fs.chmodSync(path.join(ordner, '.git/hooks/post-commit'), 0o755);
    await installiereAmbientHooks(ordner, 'inst-1', buendel);
    await installiereClsHook(ordner, 'inst-1');
    for (const [rel, text] of alt) {
      expect(fs.readFileSync(path.join(ordner, rel), 'utf8'), rel).not.toBe(text);
      expect(fs.readFileSync(path.join(ordner, `${rel}.leser`), 'utf8'), rel).toBe(text);
    }
    expect(JSON.parse(fs.readFileSync(path.join(ordner, '.claude/settings.json'), 'utf8')).permissions).toEqual({ allow: ['Bash(ls)'] });
    if (process.platform !== 'win32') expect(fs.statSync(path.join(ordner, '.git/hooks/post-commit')).mode & 0o111).toBe(0o111);
  });

  it('zwei Schreiber zugleich: am Ende steht einer der beiden ganz da, ohne Reste', async () => {
    const ziel = path.join(ordner, 'x.json');
    const texte = Array.from({ length: 12 }, (_, i) => String(i).repeat(200_000));
    await Promise.all(texte.map((t) => ersetzeDatei(ziel, t)));
    expect(texte).toContain(fs.readFileSync(ziel, 'utf8'));
    expect(fs.readdirSync(ordner).filter((f) => f.includes('cachly-tmp'))).toEqual([]);
  });
});
