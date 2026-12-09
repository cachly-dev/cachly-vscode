import { describe, expect, it, vi } from 'vitest';
import {
  PostfachStromLaeufer, STROM_ABSTAND_FEHLT_MS, STROM_ABSTAND_MAX_MS, STROM_STILLE_MS, SseLeser,
  abstandNachStatus, leseStromPost, stromAbstand, stromPfad, type StromAbhaengigkeiten, type StromAntwort,
} from './postfachStrom';

describe('SseLeser', () => {
  it('liest ein Ereignis, auch wenn die Stuecke mitten in Zeilen enden', () => {
    const l = new SseLeser();
    const text = 'retry: 5000\nevent: bereit\ndata: {"an":"copilot"}\n\n';
    const aus = [];
    for (const z of text) aus.push(...l.push(z));
    expect(aus).toEqual([{ event: 'bereit', data: '{"an":"copilot"}' }]);
  });
  it('CRLF, getrennt zwischen CR und LF, gibt keine Leerzeile dazwischen', () => {
    const l = new SseLeser();
    expect(l.push('event: post\r')).toEqual([]);
    expect(l.push('\ndata: x\r')).toEqual([]);
    expect(l.push('\n\r')).toEqual([]);
    expect(l.push('\n')).toEqual([{ event: 'post', data: 'x' }]);
  });
  it('ueberspringt Lebenszeichen, nimmt id mit, setzt mehrzeilige data zusammen', () => {
    const l = new SseLeser();
    const aus = l.push(': herz\n\nevent: post\nid: 7\ndata: a\ndata: b\n\n: herz\n\n');
    expect(aus).toEqual([{ event: 'post', id: '7', data: 'a\nb' }]);
  });
  it('mehrere Ereignisse in einem Stueck; Halbes bleibt liegen', () => {
    const l = new SseLeser();
    const aus = l.push('event: a\ndata: 1\n\nevent: b\ndata: 2\n\nevent: c\ndata: 3');
    expect(aus.map((e) => e.event)).toEqual(['a', 'b']);
    expect(l.push('\n\n').map((e) => e.event)).toEqual(['c']);
  });
});

describe('leseStromPost / Pfad / Abstaende', () => {
  it('liest post, ignoriert Fremdes und Kaputtes', () => {
    expect(leseStromPost({ event: 'post', data: '{"id":"a1","topic":"inbox:x:y","von":"claude"}' })?.id).toBe('a1');
    expect(leseStromPost({ event: 'post', data: 'kein json' })).toBeNull();
    expect(leseStromPost({ event: 'post', data: '{"topic":"t"}' })).toBeNull();
    expect(leseStromPost({ event: 'bereit', data: '{"id":"a"}' })).toBeNull();
  });
  it('Pfad mit Maskierung', () => {
    expect(stromPfad('i/1', 'copilot', 'ide-ab')).toBe('/api/v1/instances/i%2F1/postfach/strom?an=copilot&leser=ide-ab');
  });
  it('Abstand waechst von 5 s bis 5 min', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 50].map(stromAbstand)).toEqual([5000, 10000, 20000, 40000, 80000, 160000, STROM_ABSTAND_MAX_MS, STROM_ABSTAND_MAX_MS]);
  });
  it('Abstand je Status: 429 mindestens 60 s und Retry-After, 401/403/404 30 min, 5xx wachsend', () => {
    expect(abstandNachStatus(429, undefined, 0)).toBe(60_000);
    expect(abstandNachStatus(429, 120, 0)).toBe(120_000);
    expect(abstandNachStatus(429, 99999, 0)).toBe(STROM_ABSTAND_FEHLT_MS);
    for (const s of [401, 403, 404]) expect(abstandNachStatus(s, undefined, 0)).toBe(STROM_ABSTAND_FEHLT_MS);
    expect(abstandNachStatus(503, undefined, 2)).toBe(20_000);
  });
});

// ── Laeufer mit falscher Zeit und falscher Verbindung ───────────────────────

/** Steuerbarer Strom: `sende` schiebt Text hinein, `ende`/`fehler` beenden ihn. */
function falscherStrom(status = 200) {
  const warte: Array<(r: IteratorResult<string>) => void> = [];
  const puffer: string[] = [];
  let zu = false;
  let fehler: Error | undefined;
  const antwort: StromAntwort & { sende(t: string): void; ende(): void; zerreisse(e: Error): void; zu(): boolean } = {
    status,
    stuecke: {
      [Symbol.asyncIterator]() {
        return {
          next: () => new Promise<IteratorResult<string>>((res, rej) => {
            if (fehler) { rej(fehler); return; }
            if (puffer.length) { res({ value: puffer.shift()!, done: false }); return; }
            if (zu) { res({ value: undefined, done: true }); return; }
            warte.push((r) => res(r));
          }),
        };
      },
    },
    schliesse() { zu = true; while (warte.length) warte.shift()!({ value: undefined, done: true }); },
    sende(t) { if (warte.length) warte.shift()!({ value: t, done: false }); else puffer.push(t); },
    ende() { antwort.schliesse(); },
    zerreisse(e) { fehler = e; while (warte.length) warte.shift()!({ value: undefined, done: true }); },
    zu: () => zu,
  };
  return antwort;
}

async function lass(): Promise<void> { for (let i = 0; i < 10; i++) await Promise.resolve(); }

function aufbau(oeffnungen: Array<StromAntwort | Error>) {
  const timer = new Map<number, { fn: () => void; ms: number }>();
  let n = 0;
  const posts: string[] = [];
  const zustaende: boolean[] = [];
  const oeffne = vi.fn(async () => {
    const x = oeffnungen.shift();
    if (!x) throw new Error('keine Verbindung mehr vorbereitet');
    if (x instanceof Error) throw x;
    return x;
  });
  const d: StromAbhaengigkeiten = {
    oeffne,
    beiPost: (p) => posts.push(p.id),
    beiZustand: (live) => zustaende.push(live),
    setzeTimer: (fn, ms) => { const h = ++n; timer.set(h, { fn, ms }); return h; },
    loescheTimer: (h) => { timer.delete(h as number); },
  };
  const laeufer = new PostfachStromLaeufer(d);
  const naechster = () => [...timer.entries()].sort((a, b) => a[1].ms - b[1].ms)[0];
  const feuere = async (ms: number) => {
    const e = [...timer.entries()].find(([, t]) => t.ms === ms);
    expect(e, `kein Zeitgeber mit ${ms} ms in ${JSON.stringify([...timer.values()].map((t) => t.ms))}`).toBeTruthy();
    timer.delete(e![0]);
    e![1].fn();
    await lass();
  };
  return { laeufer, oeffne, timer, posts, zustaende, feuere, naechster };
}

const BEREIT = 'retry: 5000\nevent: bereit\ndata: {"an":"copilot"}\n\n';
const post = (id: string) => `event: post\nid: ${id}\ndata: {"id":"${id}","topic":"inbox:copilot:t","von":"claude","erstellt":"2026-12-09T10:00:00Z","vorschau":"hi"}\n\n`;

describe('PostfachStromLaeufer', () => {
  it('bereit setzt live, post weckt, doppelt zugestellte Stuecke gehen nicht verloren', async () => {
    const s = falscherStrom();
    const t = aufbau([s]);
    t.laeufer.start();
    await lass();
    s.sende(BEREIT + post('a'));
    s.sende(post('b').slice(0, 20));
    s.sende(post('b').slice(20));
    await lass();
    expect(t.laeufer.istLive).toBe(true);
    expect(t.zustaende).toEqual([true]);
    expect(t.posts).toEqual(['a', 'b']);
    t.laeufer.stop();
  });

  it('Netzfehler: Fallback gemeldet, Neuversuch nach 5 s, danach live', async () => {
    const s = falscherStrom();
    const t = aufbau([new Error('ECONNRESET'), s]);
    t.laeufer.start();
    await lass();
    expect(t.laeufer.istLive).toBe(false);
    expect(t.oeffne).toHaveBeenCalledTimes(1);
    await t.feuere(5000);
    expect(t.oeffne).toHaveBeenCalledTimes(2);
    s.sende(BEREIT);
    await lass();
    expect(t.laeufer.istLive).toBe(true);
    t.laeufer.stop();
  });

  it('Netzfehler hintereinander: Abstand verdoppelt sich', async () => {
    const t = aufbau([new Error('x'), new Error('x'), new Error('x')]);
    t.laeufer.start();
    await lass();
    await t.feuere(5000);
    await t.feuere(10000);
    expect(t.oeffne).toHaveBeenCalledTimes(3);
    expect([...t.timer.values()].map((x) => x.ms)).toEqual([20000]);
    t.laeufer.stop();
  });

  it('404: 30 min Ruhe; 429: mindestens 60 s und Retry-After; kein Strom, nie live', async () => {
    const a = aufbau([Object.assign(falscherStrom(404))]);
    a.laeufer.start();
    await lass();
    expect([...a.timer.values()].map((x) => x.ms)).toEqual([STROM_ABSTAND_FEHLT_MS]);
    expect(a.zustaende).toEqual([]);
    a.laeufer.stop();

    const r = Object.assign(falscherStrom(429), { retryAfterS: 90 });
    const b = aufbau([r]);
    b.laeufer.start();
    await lass();
    expect([...b.timer.values()].map((x) => x.ms)).toEqual([90_000]);
    expect(r.zu()).toBe(true);
    b.laeufer.stop();
  });

  it('live, dann Abbruch: Fallback gemeldet und Neuversuch; Backoff beginnt nach "bereit" wieder bei 5 s', async () => {
    const s1 = falscherStrom();
    const s2 = falscherStrom();
    const t = aufbau([s1, s2]);
    t.laeufer.start();
    await lass();
    s1.sende(BEREIT);
    await lass();
    s1.zerreisse(new Error('socket hang up'));
    await lass();
    expect(t.zustaende).toEqual([true, false]);
    expect([...t.timer.values()].map((x) => x.ms)).toEqual([5000]);
    await t.feuere(5000);
    s2.sende(BEREIT);
    await lass();
    expect(t.zustaende).toEqual([true, false, true]);
    t.laeufer.stop();
  });

  it('Strom ohne "bereit" (Server meldet gleich Ende) wird mit wachsendem Abstand neu versucht', async () => {
    const a = falscherStrom(); const b = falscherStrom(); const c = falscherStrom();
    const t = aufbau([a, b, c]);
    t.laeufer.start(); await lass();
    a.sende('event: ende\ndata: {"grund":"brain unreachable"}\n\n'); a.ende(); await lass();
    await t.feuere(5000);
    b.sende('event: ende\ndata: {}\n\n'); b.ende(); await lass();
    expect([...t.timer.values()].map((x) => x.ms)).toEqual([10000]);
    t.laeufer.stop();
  });

  it('Stille ueber 90 s: Verbindung wird geschlossen und neu aufgebaut', async () => {
    const s = falscherStrom();
    const t = aufbau([s, falscherStrom()]);
    t.laeufer.start(); await lass();
    s.sende(BEREIT); await lass();
    await t.feuere(STROM_STILLE_MS);
    expect(s.zu()).toBe(true);
    expect(t.laeufer.istLive).toBe(false);
    await t.feuere(5000);
    expect(t.oeffne).toHaveBeenCalledTimes(2);
    t.laeufer.stop();
  });

  it('stop: Verbindung zu, keine Zeitgeber, keine Rueckrufe mehr, kein Neuaufbau', async () => {
    const s = falscherStrom();
    const t = aufbau([s, falscherStrom()]);
    t.laeufer.start(); await lass();
    s.sende(BEREIT); await lass();
    t.laeufer.stop(); await lass();
    expect(s.zu()).toBe(true);
    expect(t.timer.size).toBe(0);
    expect(t.oeffne).toHaveBeenCalledTimes(1);
    s.sende(post('spaet')); await lass();
    expect(t.posts).toEqual([]);
  });

  it('stop waehrend des Verbindens: die spaet ankommende Antwort wird sofort geschlossen', async () => {
    const s = falscherStrom();
    let los!: (a: StromAntwort) => void;
    const t = aufbau([]);
    const laeufer = new PostfachStromLaeufer({
      oeffne: () => new Promise<StromAntwort>((r) => { los = r; }),
      beiPost: () => {}, beiZustand: () => {},
      setzeTimer: () => 1, loescheTimer: () => {},
    });
    laeufer.start(); laeufer.stop();
    los(s); await lass();
    expect(s.zu()).toBe(true);
    void t;
  });

  it('start zweimal baut nur eine Verbindung', async () => {
    const t = aufbau([falscherStrom()]);
    t.laeufer.start(); t.laeufer.start(); await lass();
    expect(t.oeffne).toHaveBeenCalledTimes(1);
    t.laeufer.stop();
  });
});
