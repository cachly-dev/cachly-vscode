/**
 * Wie lange der Einrichtungsassistent auf die Freigabe im Browser wartet.
 *
 * Der Server nennt die Frist des Geraete-Codes in `expires_in` (seit
 * 19.11.2026: 30 Minuten, damit man waehrend der Freigabe ein Konto anlegen
 * und die Mail bestaetigen kann) und den Abstand in `interval`. Der Assistent
 * fragte bis dahin fest 120 Mal im Abstand von 5 s, also 10 Minuten, und gab
 * dann "timed out" auf, obwohl der Server den Code noch 20 Minuten angenommen
 * haette. Wer Konto anlegte und die Mail bestaetigte, verlor so seine Freigabe.
 * Der MCP-Client liest dieselben Felder (sdk/mcp/src/index.ts, fristMs).
 */
export interface GeraeteFrist {
  /** Abstand zwischen zwei Abfragen in ms (mindestens 5 s, hoechstens 15 s). */
  abstandMs: number;
  /** Anzahl Abfragen, bis die Frist des Servers um ist. */
  versuche: number;
}

export function geraeteFrist(expiresIn: unknown, interval: unknown): GeraeteFrist {
  const sek = typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 600;
  const abstand = typeof interval === 'number' && Number.isFinite(interval) && interval > 0 ? interval : 5;
  const abstandMs = Math.min(Math.max(abstand, 5), 15) * 1000;
  const frist = Math.min(sek, 3600) * 1000;
  return { abstandMs, versuche: Math.max(1, Math.ceil(frist / abstandMs)) };
}
