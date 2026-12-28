// Der eine Hinweis auf das Brain-Panel (28.12.2026).
//
// Genau einmal je Installation zeigt cachly mit einem Knopf, wo das Wissen zu sehen ist: nach der ersten gelungenen
// Einrichtung oder beim ersten echten Treffer, je nachdem, was zuerst kommt. Danach nie wieder, gleich ob der Mensch
// klickt, schliesst oder nichts tut.
//
// Gemerkt wird das VOR dem Zeigen und an zwei Stellen. globalState allein genuegt nicht: Jedes Fenster haelt seine eigene
// Kopie und erfaehrt erst kurz danach von einer Aenderung, zwei Fenster im selben Moment zeigten den Hinweis also beide.
// Eine Datei neu anzulegen (`wx`) gelingt dagegen nur einem. Laesst sich dort nicht schreiben, gilt globalState.
//
// Rein, ohne `vscode`. Wann der Hinweis stoeren darf, entscheidet zeigePanelHinweis in extension.ts.

import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

export const PANEL_KNOPF = 'Open Brain panel';
export const HINWEIS_MARKE = 'cachly.panelHintShown';
const HINWEIS_DATEI = 'panel-hint-shown';

export interface Ablage {
  get<T>(name: string, vorgabe: T): T;
  update(name: string, wert: unknown): PromiseLike<void>;
  keys(): readonly string[];
}

/** Kam er schon? Bis 0.14.7 war es die Meldung "First Brain hit", gemerkt je Brain unter `firstHit:<id>`. */
export function hinweisKam(ablage: Ablage, ordner?: string): boolean {
  return ablage.get(HINWEIS_MARKE, false)
    || ablage.keys().some((k) => k.startsWith('firstHit:') && ablage.get(k, false))
    || (ordner !== undefined && existsSync(join(ordner, HINWEIS_DATEI)));
}

/** Nimmt den Hinweis fuer dieses Fenster. false: Er kam schon, oder ein anderes Fenster war schneller. */
export async function nimmHinweis(ablage: Ablage, ordner?: string): Promise<boolean> {
  if (hinweisKam(ablage, ordner)) return false;
  const erster = ordner === undefined || legeAn(ordner);
  await ablage.update(HINWEIS_MARKE, true);
  return erster;
}

function legeAn(ordner: string): boolean {
  try {
    mkdirSync(ordner, { recursive: true });
    writeFileSync(join(ordner, HINWEIS_DATEI), 'cachly showed its one hint about the Brain panel. This file keeps it from coming back.\n', { flag: 'wx' });
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== 'EEXIST';
  }
}
