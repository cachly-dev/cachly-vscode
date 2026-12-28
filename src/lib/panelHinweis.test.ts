import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { HINWEIS_MARKE, hinweisKam, nimmHinweis, type Ablage } from './panelHinweis';

const ordner: string[] = [];
const tmp = () => { const p = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-hinweis-')); ordner.push(p); return p; };
afterEach(() => { for (const p of ordner.splice(0)) fs.rmSync(p, { recursive: true, force: true }); });

/** globalState eines Fensters. `kopie`: was es beim Oeffnen sah. */
function ablage(kopie: Record<string, unknown> = {}): Ablage {
  const werte = new Map(Object.entries(kopie));
  return {
    get: <T>(name: string, vorgabe: T) => (werte.has(name) ? werte.get(name) as T : vorgabe),
    update: async (name, wert) => { werte.set(name, wert); },
    keys: () => [...werte.keys()],
  };
}

describe('Genau ein Hinweis je Installation', () => {
  it('einmal genommen, nie wieder, auch nach einem Neustart', async () => {
    const speicher = path.join(tmp(), 'globalStorage', 'cachly');
    const a = ablage();
    expect(hinweisKam(a, speicher)).toBe(false);
    expect(await nimmHinweis(a, speicher)).toBe(true);
    expect(await nimmHinweis(a, speicher)).toBe(false);
    expect(await nimmHinweis(ablage({ [HINWEIS_MARKE]: true }), speicher)).toBe(false);
  });

  it('zwei Fenster: Jedes sieht seine eigene Kopie von globalState, nur eines bekommt ihn', async () => {
    const speicher = path.join(tmp(), 'cachly');
    const fenster = [ablage(), ablage(), ablage()];
    const genommen = await Promise.all(fenster.map((f) => nimmHinweis(f, speicher)));
    expect(genommen).toEqual([true, false, false]);
    expect(fenster.every((f) => hinweisKam(f, speicher))).toBe(true);
  });

  // Ein Verweis ins Leere ist genau dieser Moment: Nachsehen sagt "frei", Anlegen sagt "vergeben".
  it.skipIf(process.platform === 'win32')('ein anderes Fenster kommt zwischen Nachsehen und Anlegen zuvor', async () => {
    const speicher = tmp();
    fs.symlinkSync(path.join(speicher, 'gibt-es-nicht'), path.join(speicher, 'panel-hint-shown'));
    const a = ablage();
    expect(hinweisKam(a, speicher)).toBe(false);
    expect(await nimmHinweis(a, speicher)).toBe(false);
    expect(a.get(HINWEIS_MARKE, false)).toBe(true);
  });

  it('geht der Eintrag in globalState verloren (ein anderes Fenster schrieb darueber), haelt die Datei', async () => {
    const speicher = path.join(tmp(), 'cachly');
    await nimmHinweis(ablage(), speicher);
    expect(hinweisKam(ablage(), speicher)).toBe(true);
    expect(await nimmHinweis(ablage(), speicher)).toBe(false);
  });

  it('laesst sich der Ordner nicht anlegen oder gibt es keinen, gilt globalState allein', async () => {
    const datei = path.join(tmp(), 'keinOrdner');
    fs.writeFileSync(datei, '');
    for (const speicher of [path.join(datei, 'cachly'), undefined]) {
      const a = ablage();
      expect(await nimmHinweis(a, speicher)).toBe(true);
      expect(await nimmHinweis(a, speicher)).toBe(false);
    }
  });

  it('wer bis 0.14.7 "First Brain hit" sah, hatte ihn schon', async () => {
    expect(await nimmHinweis(ablage({ 'firstHit:99999999-aaaa': true }), tmp())).toBe(false);
    expect(await nimmHinweis(ablage({ 'firstHit:99999999-aaaa': false }), tmp())).toBe(true);
  });
});
