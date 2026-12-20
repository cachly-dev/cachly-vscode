// Erster echter Brain-Aufruf direkt nach der Einrichtung (19.12.2026).
//
// Befund Morgenbericht 19.12.: VS Code device_flow_completed -> first_call_success
// fiel in 7 Tagen von 2 auf 0. `first_call_success` meldet sonst nur der MCP-Server,
// beim ersten Werkzeugaufruf des KI-Agenten. Die Erweiterung schloss den Device-Flow
// ab, schrieb die Configs und wartete dann darauf, dass jemand den Agenten fragt.
// Wer das nicht gleich tat (oder dessen MCP-Client nicht startete), blieb im Trichter
// haengen. Jetzt ruft die Erweiterung das Brain nach der Einrichtung selbst einmal an.
//
// Gemeldet wird nur, was wirklich gelang: eine 2xx-Antwort der eigenen Instanz mit
// dem eben gespeicherten Schluessel. Scheitert der Aufruf, bleibt das Ereignis aus
// und der Merker frei fuer den naechsten Versuch.

export type HoleJson = (url: string, apiKey: string) => Promise<unknown>;

export interface ErsterAufrufErgebnis {
  ok: boolean;
  /** Stichwort fuer die Telemetrie, nie Pfade oder Namen. */
  grund: 'ok' | 'keine-instanz' | 'abgewiesen' | 'fehler';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ein Aufruf an die eigene Instanz (Gesundheitsabfrage). Wirft nie. */
export async function ersterBrainAufruf(
  hole: HoleJson,
  baseUrl: string,
  apiKey: string,
  instanceId: string,
): Promise<ErsterAufrufErgebnis> {
  if (!apiKey || !UUID.test(instanceId)) return { ok: false, grund: 'keine-instanz' };
  try {
    const antwort = await hole(`${baseUrl.replace(/\/+$/, '')}/api/v1/instances/${instanceId}`, apiKey);
    return antwort !== null && typeof antwort === 'object' ? { ok: true, grund: 'ok' } : { ok: false, grund: 'fehler' };
  } catch (e) {
    const status = (e as { status?: unknown } | null)?.status;
    return { ok: false, grund: status === 401 || status === 403 ? 'abgewiesen' : 'fehler' };
  }
}

/** Merker in globalState: der erste Aufruf wurde schon gemeldet. */
export const ERSTER_AUFRUF_MERKER = 'ersterAufrufGemeldet';

export interface ErsterAufrufAbhaengigkeiten {
  hole: HoleJson;
  /** Liest den dauerhaften Merker (globalState). */
  merkerGesetzt: () => boolean;
  setzeMerker: () => void | Promise<void>;
  melde: () => void;
}

/**
 * Meldet first_call_success hoechstens EINMAL je Installation und von JEDEM Einrichtungsweg aus.
 *
 * Befund 20.12.2026: ersterBrainAufruf hing nur an finishSetup (manueller Assistent). Der
 * Hauptweg silentAutoSetup (GitHub/Test-Brain ohne Klick) und jede schon eingerichtete
 * Installation riefen ihn nie, also blieb der Trichterschritt bei 0. Wer die Instanz noch
 * startend erwischte, wurde nie nachgeholt. Der Merker steht erst nach Erfolg, damit ein
 * Fehlschlag (Netz, Instanz startet noch) beim naechsten Start erneut versucht wird.
 */
export async function meldeErstenAufrufEinmal(
  d: ErsterAufrufAbhaengigkeiten,
  baseUrl: string,
  apiKey: string,
  instanceId: string,
): Promise<ErsterAufrufErgebnis> {
  if (d.merkerGesetzt()) return { ok: true, grund: 'ok' };
  const r = await ersterBrainAufruf(d.hole, baseUrl, apiKey, instanceId);
  if (r.ok) {
    d.melde();
    try { await d.setzeMerker(); } catch { /* Merker ist nur eine Abkuerzung */ }
  }
  return r;
}
