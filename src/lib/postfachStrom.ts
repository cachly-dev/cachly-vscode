/**
 * KI-Postfach, Paket C3: Live-Strom statt reinem Abruf alle 60 s.
 *
 * Die Erweiterung haelt `GET /api/v1/instances/:id/postfach/strom?an=<name>&leser=<id>`
 * offen (SSE, Server: api/internal/handler/postfach_strom.go). Der Server meldet
 * dort mit dem Ereignis `post` jede neue Nachricht in unter einer Sekunde, aber nur
 * mit id, topic, Absender, Zeit und 100 Zeichen. Den vollen Text holt die
 * Erweiterung danach wie bisher mit `GET /postfach?voll=1`. Der Strom ist also
 * nur der Wecker, nicht die Quelle.
 *
 * Faellt der Strom aus (404, 429, Netz, Abbruch), laeuft der Abruf alle 60 s
 * weiter und der Laeufer versucht es mit wachsendem Abstand neu.
 *
 * Rein und ohne `vscode`: Verbindung und Zeitgeber kommen von aussen, damit
 * die Tests ohne Netz und ohne echte Zeit laufen.
 */

/** Ein fertiges SSE-Ereignis. */
export interface SseEreignis {
  event: string;
  data: string;
  id?: string;
}

/** Was das Ereignis `post` traegt (api: postfachEreignis). */
export interface StromPost {
  id: string;
  topic: string;
  von?: string;
  erstellt?: string;
  vorschau?: string;
}

/**
 * Liest SSE Stueck fuer Stueck. Die Stuecke duerfen an jeder Stelle enden,
 * auch mitten in einer Zeile oder zwischen CR und LF.
 */
export class SseLeser {
  private rest = '';
  private event = '';
  private daten: string[] = [];
  private id: string | undefined;

  push(text: string): SseEreignis[] {
    const aus: SseEreignis[] = [];
    let puffer = this.rest + text;
    this.rest = '';
    // Ein CR am Ende kann der Anfang eines CRLF sein: erst mit dem naechsten Stueck entscheiden.
    if (puffer.endsWith('\r')) { this.rest = '\r'; puffer = puffer.slice(0, -1); }
    const zeilen = puffer.split(/\r\n|\n|\r/);
    // Das letzte Stueck hat noch kein Zeilenende.
    this.rest = zeilen.pop()! + this.rest;
    for (const z of zeilen) {
      const e = this.zeile(z);
      if (e) aus.push(e);
    }
    return aus;
  }

  private zeile(z: string): SseEreignis | undefined {
    if (z === '') {
      if (this.daten.length === 0 && !this.event) { this.id = undefined; return undefined; }
      const e: SseEreignis = { event: this.event || 'message', data: this.daten.join('\n') };
      if (this.id !== undefined) e.id = this.id;
      this.event = ''; this.daten = []; this.id = undefined;
      return e;
    }
    if (z.startsWith(':')) return undefined; // Lebenszeichen / Kommentar
    const i = z.indexOf(':');
    const feld = i === -1 ? z : z.slice(0, i);
    let wert = i === -1 ? '' : z.slice(i + 1);
    if (wert.startsWith(' ')) wert = wert.slice(1);
    if (feld === 'event') this.event = wert;
    else if (feld === 'data') this.daten.push(wert);
    else if (feld === 'id') this.id = wert;
    return undefined;
  }
}

/** Adresse des Stroms. */
export function stromPfad(instanz: string, an: string, leser: string): string {
  return `/api/v1/instances/${encodeURIComponent(instanz)}/postfach/strom?an=${encodeURIComponent(an)}`
    + `&leser=${encodeURIComponent(leser)}`;
}

/** Das Ereignis `post` als Wert; null bei kaputtem Inhalt (wird ignoriert, der Abruf holt es). */
export function leseStromPost(e: SseEreignis): StromPost | null {
  if (e.event !== 'post') return null;
  try {
    const v = JSON.parse(e.data) as Partial<StromPost>;
    if (typeof v?.id !== 'string' || v.id === '') return null;
    return { id: v.id, topic: String(v.topic ?? ''), von: v.von, erstellt: v.erstellt, vorschau: v.vorschau };
  } catch {
    return null;
  }
}

/** Kleinster Abstand zwischen zwei Versuchen. */
export const STROM_ABSTAND_MIN_MS = 5_000;
/** Groesster Abstand bei Netzfehlern und Serverfehlern. */
export const STROM_ABSTAND_MAX_MS = 5 * 60_000;
/** 429: der Server will mindestens eine Minute Ruhe (Retry-After: 60). */
export const STROM_ABSTAND_429_MS = 60_000;
/** 401/403/404: der Weg fehlt oder der Schluessel wird abgelehnt. Selten neu versuchen. */
export const STROM_ABSTAND_FEHLT_MS = 30 * 60_000;
/** Der Server sendet alle 25 s ein Lebenszeichen. Nach 90 s Stille gilt die Leitung als tot. */
export const STROM_STILLE_MS = 90_000;

/** Abstand vor dem n-ten Versuch (n ab 0): 5 s, 10 s, 20 s ... bis 5 min. Ohne Zufall. */
export function stromAbstand(versuch: number): number {
  const n = Math.max(0, Math.floor(versuch));
  return Math.min(STROM_ABSTAND_MAX_MS, STROM_ABSTAND_MIN_MS * 2 ** Math.min(n, 16));
}

/** Abstand nach einer Antwort, die kein Strom ist. */
export function abstandNachStatus(status: number, retryAfterS: number | undefined, versuch: number): number {
  if (status === 429) {
    const r = retryAfterS && retryAfterS > 0 ? retryAfterS * 1000 : 0;
    return Math.min(STROM_ABSTAND_FEHLT_MS, Math.max(STROM_ABSTAND_429_MS, r));
  }
  if (status === 401 || status === 403 || status === 404) return STROM_ABSTAND_FEHLT_MS;
  return stromAbstand(versuch);
}

/** Eine geoeffnete Antwort. `schliesse` beendet Verbindung und Lesen. */
export interface StromAntwort {
  status: number;
  retryAfterS?: number;
  stuecke: AsyncIterable<Uint8Array | string>;
  schliesse(): void;
}

export interface StromAbhaengigkeiten {
  /** Verbindung aufbauen. Wirft bei Netzfehlern. */
  oeffne(): Promise<StromAntwort>;
  /** Neue Post gemeldet. Der volle Text kommt aus dem normalen Abruf. */
  beiPost(post: StromPost): void;
  /** Strom steht (true) oder ist weg (false). Bei false laeuft der 60-s-Abruf. */
  beiZustand(live: boolean, grund: string): void;
  setzeTimer(fn: () => void, ms: number): unknown;
  loescheTimer(handle: unknown): void;
  /** 0..1; fuer die Streuung des Abstands. Ohne Angabe keine Streuung. */
  zufall?: () => number;
  log?: (text: string) => void;
}

/**
 * Haelt den Strom offen, verbindet bei Abbruch neu und meldet, ob er lebt.
 * `stop()` beendet alles: Verbindung zu, Zeitgeber weg, keine Rueckrufe mehr.
 */
export class PostfachStromLaeufer {
  private laeuft = false;
  private live = false;
  private versuch = 0;
  private lauf = 0;
  private neuTimer: unknown;
  private stilleTimer: unknown;
  private aktuell: StromAntwort | undefined;

  constructor(private readonly d: StromAbhaengigkeiten) {}

  get istLive(): boolean { return this.live; }

  start(): void {
    if (this.laeuft) return;
    this.laeuft = true;
    void this.verbinde();
  }

  stop(): void {
    this.laeuft = false;
    this.lauf++;
    if (this.neuTimer !== undefined) this.d.loescheTimer(this.neuTimer);
    this.neuTimer = undefined;
    this.stilleStop();
    const a = this.aktuell;
    this.aktuell = undefined;
    try { a?.schliesse(); } catch { /* schon zu */ }
    this.live = false;
  }

  private setzeLive(live: boolean, grund: string): void {
    if (this.live === live) return;
    this.live = live;
    this.d.beiZustand(live, grund);
  }

  private plane(ms: number, grund: string): void {
    this.setzeLive(false, grund);
    if (!this.laeuft) return;
    const streu = this.d.zufall ? 0.8 + 0.4 * this.d.zufall() : 1;
    const warte = Math.round(ms * streu);
    this.d.log?.(`postfach strom: ${grund}, neuer Versuch in ${Math.round(warte / 1000)} s`);
    this.neuTimer = this.d.setzeTimer(() => { this.neuTimer = undefined; void this.verbinde(); }, warte);
  }

  private stilleStart(lauf: number): void {
    this.stilleStop();
    this.stilleTimer = this.d.setzeTimer(() => {
      if (lauf !== this.lauf) return;
      this.d.log?.('postfach strom: keine Daten seit 90 s, Verbindung wird geschlossen');
      try { this.aktuell?.schliesse(); } catch { /* schon zu */ }
    }, STROM_STILLE_MS);
  }

  private stilleStop(): void {
    if (this.stilleTimer !== undefined) this.d.loescheTimer(this.stilleTimer);
    this.stilleTimer = undefined;
  }

  private async verbinde(): Promise<void> {
    if (!this.laeuft) return;
    const lauf = ++this.lauf;
    let antwort: StromAntwort;
    try {
      antwort = await this.d.oeffne();
    } catch (e) {
      if (lauf !== this.lauf) return;
      const abstand = stromAbstand(this.versuch++);
      this.plane(abstand, `Netzfehler (${String((e as Error)?.message ?? e)})`);
      return;
    }
    if (lauf !== this.lauf) { try { antwort.schliesse(); } catch { /* */ } return; }
    this.aktuell = antwort;

    if (antwort.status !== 200) {
      try { antwort.schliesse(); } catch { /* */ }
      this.aktuell = undefined;
      this.plane(abstandNachStatus(antwort.status, antwort.retryAfterS, this.versuch++), `HTTP ${antwort.status}`);
      return;
    }

    const leser = new SseLeser();
    const dekoder = new TextDecoder('utf-8');
    let grund = 'Strom beendet';
    let bereit = false;
    this.stilleStart(lauf);
    try {
      for await (const stueck of antwort.stuecke) {
        if (lauf !== this.lauf) return;
        this.stilleStart(lauf);
        const text = typeof stueck === 'string' ? stueck : dekoder.decode(stueck, { stream: true });
        for (const e of leser.push(text)) {
          if (e.event === 'bereit') {
            bereit = true;
            this.versuch = 0;
            this.setzeLive(true, 'bereit');
          } else if (e.event === 'post') {
            const p = leseStromPost(e);
            if (p) this.d.beiPost(p);
          } else if (e.event === 'ende') {
            grund = 'Server beendet den Strom';
          }
        }
      }
    } catch (e) {
      grund = `Lesefehler (${String((e as Error)?.message ?? e)})`;
    }
    if (lauf !== this.lauf) return;
    this.stilleStop();
    this.aktuell = undefined;
    try { antwort.schliesse(); } catch { /* */ }
    // Der Server beendet jeden Strom nach 30 min; das ist der Regelfall und kein Fehler.
    this.plane(stromAbstand(bereit ? 0 : this.versuch++), grund);
  }
}
