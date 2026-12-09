/**
 * KI-Postfach, Paket C3: "Open in chat".
 *
 * Der Knopf fuellt den Chat des Editors mit dem gerahmten Text (`chatText`).
 * Gesendet wird nichts: Der Mensch sieht den Text im Eingabefeld und drueckt
 * selbst Enter. Kennt der Editor den Befehl nicht (aeltere Version, anderer
 * Fork), landet der Text in der Zwischenablage und die Statusleiste sagt es.
 *
 * Rein und ohne `vscode`: Befehle, Zwischenablage und Statusleiste kommen von aussen.
 */

export const CHAT_BEFEHL = 'workbench.action.chat.open';

export interface ChatAbhaengigkeiten {
  alleBefehle(): PromiseLike<string[]>;
  fuehreAus(befehl: string, ...args: unknown[]): PromiseLike<unknown>;
  schreibeZwischenablage(text: string): PromiseLike<void>;
  statusHinweis(text: string, ms: number): void;
}

/** Ergebnis: im Chat geoeffnet oder auf die Zwischenablage ausgewichen. */
export async function oeffneImChat(text: string, d: ChatAbhaengigkeiten): Promise<'chat' | 'zwischenablage'> {
  let da = false;
  try { da = (await d.alleBefehle()).includes(CHAT_BEFEHL); } catch { da = false; }
  if (da) {
    try {
      await d.fuehreAus(CHAT_BEFEHL, { query: text });
      return 'chat';
    } catch { /* faellt unten auf die Zwischenablage */ }
  }
  await d.schreibeZwischenablage(text);
  d.statusHinweis('$(clippy) cachly: this editor cannot open the chat from here. Message copied, paste it into your chat.', 8000);
  return 'zwischenablage';
}
