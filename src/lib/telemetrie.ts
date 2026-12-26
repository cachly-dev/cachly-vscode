// Nutzungsereignisse (POST /api/v1/telemetry/mcp) nur mit Zustimmung (26.12.2026).
//
// Bis 0.14.6 gingen sie ohne Frage hinaus, auch wenn die Telemetrie in VS Code abgeschaltet war. Das
// JetBrains-Plugin fragt vorher (Einwilligung.kt). Jetzt muessen zwei Schalter an sein:
//   1. der des Editors: vscode.env.isTelemetryEnabled (telemetry.telemetryLevel "all")
//   2. der eigene: cachly.telemetry.enabled, ab Werk aus
// Fehlt eine der beiden Auskuenfte, heisst das nein.
//
// Rein, ohne `vscode`. Gesendet wird nur in trackVSCodeEvent (extension.ts); telemetrie.test.ts haelt das fest.

/** Name der Einstellung unter `cachly`. */
export const TELEMETRIE_EINSTELLUNG = 'telemetry.enabled';

export interface GeleseneEinstellung { globalValue?: unknown }

/**
 * Darf ein Nutzungsereignis hinaus? `eigene` ist die Auskunft von `inspect()`: Es zaehlt nur, was der Nutzer in
 * SEINEN Einstellungen stehen hat. Ein geklontes Repo darf nicht in `.vscode/settings.json` fuer ihn zustimmen.
 */
export function telemetrieErlaubt(editor: boolean | undefined, eigene: GeleseneEinstellung | undefined): boolean {
  return editor === true && eigene?.globalValue === true;
}
