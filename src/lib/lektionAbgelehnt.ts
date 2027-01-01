import { saeubere } from './geheimnisWache';

/**
 * HTTP 409 auf POST /instances/:id/learn ist eine endgueltige Absage der API (ab MCP 0.14.16):
 *   - topic_exists_team:        das Thema ist schon eine Team-Lektion (privat gespeichert werden soll)
 *   - outcome_change_foreign:   ein anderer Schreiber aendert das Ergebnis einer Lektion nicht
 * Ein neuer Versuch gibt dieselbe Antwort. Die Lektion gehoert darum NICHT in die Warteschlange
 * (sonst stuende sie dort fuer immer), und der Nutzer liest den Text der API einmal.
 *
 * Bewusst getrennt von istAbgelehnt (401/403/404 = Schluessel oder Brain): dort stoppt das Senden der
 * ganzen Warteschlange und die Meldung fuehrt zu "Connect Brain" — beides waere bei 409 falsch.
 */
export function istLektionAbgelehnt(e: unknown): boolean {
  return !!e && typeof e === 'object' && (e as { status?: unknown }).status === 409;
}

/** Der Satz `error` aus der Antwort der API; ohne ihn ein allgemeiner Satz. */
export function abweisungText(e: unknown): string {
  const body = e && typeof e === 'object' ? (e as { body?: unknown }).body : undefined;
  const text = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined;
  return typeof text === 'string' && text.trim() ? saeubere(text).trim() : 'The server did not accept this lesson because another writer already stored one under this topic.';
}
