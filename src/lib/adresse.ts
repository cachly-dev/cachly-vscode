// Wann die Erweiterung einem Sofort-Test-Nutzer "Konto verknuepfen" anbietet.
// Rein, ohne `vscode`-Import, damit die Regel schnell pruefbar ist (adresse.test.ts).
//
// Hintergrund (04.12.2026): Bei 5 Lektionen als Schwelle kamen in 7 Tagen 37 neue
// Sofort-Tests und 0 Uebernahmen. Die Schwelle ist jetzt 1: sobald eine Lektion im
// Brain liegt, ist das Angebot sichtbar. Es steht als Dauer-Knopf in der
// Statusleiste, nicht als Fenster, das sich wegklicken laesst und 14 Tage schweigt.

/** Ab so vielen Lektionen erscheint der Verknuepfen-Knopf in der Statusleiste. */
export const ADRESSE_SCHWELLE = 1;

/**
 * Ja, wenn ein Sofort-Test-Schluessel ohne Konto dahinter genutzt wird, das Brain
 * mindestens ADRESSE_SCHWELLE Lektionen hat und es nicht im Notbetrieb laeuft.
 * Verknuepfte Konten (cky_live_) und eigene Testschluessel bekommen keinen Knopf.
 */
export function adresseCtaFaellig(o: { lessons: number; imNotbetrieb: boolean; apiKey: string }): boolean {
  if (o.imNotbetrieb) return false;
  if (o.lessons < ADRESSE_SCHWELLE) return false;
  return o.apiKey.startsWith('cky_trial_');
}
