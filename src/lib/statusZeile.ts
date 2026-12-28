// Die Statusleiste eines gesunden Brains: eine Zeile, und ihre Erklaerung beim Darueberfahren (28.12.2026).
//
//   Brain: 65 lessons · 12/500 recalls
//
// Nur Gezaehltes, und was null ist, fehlt. Aktive Regeln stehen deshalb nicht dabei, obwohl die Zeile beim
// Sitzungsstart sie nennt (sdk/mcp/src/quittung.ts, startZeile): GET /memory liefert die 50 meistgenutzten Lektionen,
// nicht alle, und ohne archiviert, widerlegt und abgelaufen. Eine Zahl daraus waere geraten.
//
// Rein, ohne `vscode`. Fehler, Einrichtung und Adresse haben eigene Texte (updateStatusBar in extension.ts).

import { ausgeblendet, mehrzahl } from './quittung';

export interface StatusAngaben {
  lektionen: number;
  /** Abrufe in diesem Monat. */
  abrufe: number;
  /** Abrufe im Monat laut Tarif, -1: unbegrenzt. */
  grenze: number;
}

/** Aus welcher Sicht Lektionen anderer Projekte ausgeblendet sind (lib/projektBereich.ts). */
export interface StatusBereich {
  projekt: string;
  woanders: ReadonlyMap<string, readonly unknown[]>;
  /** Nur bei einer gekuerzten Liste: So viele der meistgenutzten Lektionen wurden angesehen. */
  angesehen?: number;
}

export function statusText({ lektionen, abrufe, grenze }: StatusAngaben): string {
  const teile = [
    lektionen && mehrzahl(lektionen, 'lesson'),
    abrufe && (grenze > 0 ? `${abrufe}/${grenze} recalls` : mehrzahl(abrufe, 'recall')),
  ].filter(Boolean);
  return `Brain: ${teile.length ? teile.join(' · ') : 'counts not available'}`;
}

/** Namen anderer Projekte kommen aus dem Brain: Ohne das ergaebe `![](https://…)` ein Bild von einem fremden Server. */
const alsText = (s: string): string => s.replace(/[\\`*_{}[\]()#+\-!~|<>&$]/g, '\\$&');

/** Eine bis zwei Zeilen in Markdown: was die Zahlen heissen, und was fuer dieses Projekt ausgeblendet ist. */
export function statusErklaerung({ lektionen, abrufe, grenze }: StatusAngaben, b?: StatusBereich): string {
  const saetze = [
    lektionen && `holds **${mehrzahl(lektionen, 'lesson')}**`,
    abrufe && `was asked **${grenze > 0 ? `${abrufe} of ${grenze} times` : mehrzahl(abrufe, 'time')}** this month`,
  ].filter(Boolean);
  const zahlen = saetze.length ? `Your Brain ${saetze.join(' and ')}.` : '';
  const weg = b ? ausgeblendet(b.woanders) : '';
  const umfang = b?.angesehen ? `, counted in the ${b.angesehen} most used` : '';
  return [zahlen, weg && `For **${alsText(b!.projekt)}**: ${alsText(weg)}${umfang}.`].filter(Boolean).join('\n\n');
}
