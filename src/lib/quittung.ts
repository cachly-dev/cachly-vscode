// Die Quittung: eine Zeile, die der Mensch sieht, wenn cachly wirklich etwas zurueckgebracht hat (28.12.2026).
//
//   cachly: brought back 3 lessons (docker:layer-cache +2) · 2 of other projects kept out (fambande 2)
//
// Wortlaut und Regeln wie in sdk/mcp/src/quittung.ts: nur Gezaehltes, was null ist, fehlt, und ohne Treffer gibt es
// keine Quittung. Das Thema kommt aus dem Brain, und dort schreiben auch andere. Es wird darum entschaerft und auf eine
// Zeile gekuerzt; ohne runde Klammern ergibt es in VS Code auch keinen Link und kein `$(icon)`.
//
// Holt die Erweiterung selbst Lektionen, kennt sie die Treffer. Holt sie der KI-Agent, sieht sie nur, dass Zaehler
// gestiegen sind (zurueckSeit). Rein, ohne `vscode`.

import { entschaerfe } from './postfachHinweis';
import { summe, zaehlung } from './projektBereich';

/** = QUITTUNG_THEMA_MAX in sdk/mcp/src/quittung.ts */
const QUITTUNG_THEMA_MAX = 60;

/** = quittungsThema in sdk/mcp/src/quittung.ts */
export function quittungsThema(wert: unknown): string {
  if (typeof wert !== 'string') return '';
  const rein = entschaerfe(wert).replace(/\s+/g, ' ').replace(/[()]/g, '').trim();
  if (!rein) return '';
  return rein.length > QUITTUNG_THEMA_MAX ? `${rein.slice(0, QUITTUNG_THEMA_MAX - 1)}…` : rein;
}

/** = mehrzahl in sdk/mcp/src/quittung.ts */
export const mehrzahl = (n: number, eins: string, viele = `${eins}s`): string => `${n} ${n === 1 ? eins : viele}`;

type JeProjekt = ReadonlyMap<string, readonly unknown[]>;
const NICHTS: JeProjekt = new Map();

/** "2 of other projects kept out (fambande 2)", '' wenn nichts ausgeblendet ist. Auch die Namen kommen aus dem Brain. */
export function ausgeblendet(woanders: JeProjekt): string {
  const je = new Map<string, unknown[]>();
  for (const [projekt, liste] of woanders) {
    const name = quittungsThema(projekt) || 'another project';
    je.set(name, [...(je.get(name) ?? []), ...liste]);
  }
  return je.size ? `${summe(je)} of other projects kept out (${zaehlung(je)})` : '';
}

/** Die Quittung fuer diese Lektionen (beste zuerst). '' ohne Lektion und ohne brauchbares Thema. */
export function quittungsZeile(hier: ReadonlyArray<{ topic?: unknown }>, woanders: JeProjekt = NICHTS): string {
  const thema = quittungsThema(hier[0]?.topic);
  if (!thema) return '';
  const mehr = hier.length > 1 ? ` +${hier.length - 1}` : '';
  return [`cachly: brought back ${mehrzahl(hier.length, 'lesson')} (${thema}${mehr})`, ausgeblendet(woanders)].filter(Boolean).join(' · ');
}

// ── Was der KI-Agent geholt hat ──────────────────────────────────────────────

/** So viele Lektionen nennt GET /memory hoechstens, die meistgenutzten zuerst (speicher_uebersicht_handler.go). */
export const LISTE_MAX = 50;

/** Post zwischen KI-Werkzeugen ist keine Lektion. In der Liste steht sie hinter allen Lektionen. */
export const istPost = (topic: string): boolean => /^inbox:/i.test(topic);

interface Gezaehlt { topic: string; recall_count?: number }

/** Der Zaehler je Lektion, zum Vergleich beim naechsten Blick. */
export const abrufStand = (lektionen: readonly Gezaehlt[]): ReadonlyMap<string, number> =>
  new Map(lektionen.filter((l) => !istPost(l.topic)).map((l) => [l.topic, l.recall_count ?? 0]));

/**
 * Die Lektionen, deren Zaehler seit `vorher` gestiegen ist, in der alten Reihenfolge. Nur was sicher ist: Taucht eine
 * neu auf, weil die Liste voll war, stand sie vorher dahinter, also hoechstens gleichauf mit der letzten. Erst darueber
 * ist sie gewiss gestiegen. War die Liste nicht voll, kann sie auch aus einem anderen Grund neu sein: Sie zaehlt nicht.
 */
export function zurueckSeit<L extends Gezaehlt>(vorher: ReadonlyMap<string, number>, jetzt: readonly L[]): L[] {
  const letzte = vorher.size < LISTE_MAX ? Infinity : Math.min(...vorher.values());
  return jetzt.filter((l) => !istPost(l.topic) && (l.recall_count ?? 0) > (vorher.get(l.topic) ?? letzte));
}
