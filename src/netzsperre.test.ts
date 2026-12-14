// Gegenprobe zur Netzsperre (__fixtures__/netzsperre.cjs).
//
// Anlass 14.12.2026: Tests dieser Erweiterung schickten echte Anfragen an
// api.cachly.dev. 20 Absagen (401) in 5 Minuten sperren den Anschluss des
// Entwicklers fuer Stunden.
//
// Diese Datei sendet auch dann nichts, wenn die Netzsperre fehlt oder ein Loch
// hat: Unter ihr liegt eine zweite Sperre auf der Namensaufloesung. Fehlt die
// Netzsperre, meldet sich diese zweite, und der Test ist rot.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import * as http from 'http';
import * as https from 'https';
import { createRequire } from 'module';
import type { AddressInfo } from 'net';

const ZIEL = 'https://api.cachly.dev/health';

interface Netzsperre { abholen(): string[]; pruefe(wo: string): void }
const sperre = () => (globalThis as Record<symbol, unknown>)[Symbol.for('cachly.netzsperre')] as Netzsperre;

const dns = createRequire(import.meta.url)('dns') as { lookup: (...a: unknown[]) => unknown };
const lookupEcht = dns.lookup;
const nachgeschlagen: string[] = [];

beforeAll(() => {
  dns.lookup = (...a: unknown[]) => {
    // listen() und connect() schlagen auch Loopback-Adressen nach: die bleiben erlaubt.
    if (['localhost', '127.0.0.1', '::1'].includes(String(a[0]))) return lookupEcht(...a);
    nachgeschlagen.push(String(a[0]));
    const fertig = a[a.length - 1] as (e: Error) => void;
    process.nextTick(fertig, Object.assign(new Error('zweite Sperre: keine Namensaufloesung im Test'), { code: 'ENOTFOUND' }));
    return undefined;
  };
});
afterAll(() => { dns.lookup = lookupEcht; });
beforeEach(() => { nachgeschlagen.length = 0; });

/** Die Meldung, mit der die Anfrage scheitert; "Antwort erhalten", falls sie durchging. */
function scheitert(starte: (antwort: () => void) => http.ClientRequest): Promise<string> {
  return new Promise((fertig) => {
    const anfrage = starte(() => { anfrage.destroy(); fertig('Antwort erhalten'); });
    anfrage.on('error', (e) => fertig(e.message));
  });
}

describe('Netzsperre: fremde Rechner', () => {
  const wege: Array<[string, string, () => Promise<string>]> = [
    ['https.request', 'api.cachly.dev:443', () => scheitert((ok) => https.request(ZIEL, { method: 'POST' }, ok).end())],
    ['https.get', 'api.cachly.dev:443', () => scheitert((ok) => https.get(ZIEL, ok))],
    ['http.request', 'api.cachly.dev:80', () => scheitert((ok) => http.request(ZIEL.replace('https:', 'http:'), ok).end())],
    ['fetch', 'api.cachly.dev:443', () => fetch(ZIEL).then(
      () => 'Antwort erhalten',
      (e: Error & { cause?: Error }) => e.cause?.message ?? e.message,
    )],
  ];

  it.each(wege)('%s scheitert laut, ohne dass etwas den Rechner verlaesst', async (_name, ziel, sende) => {
    expect(await sende()).toMatch(/^Netzsperre: .*api\.cachly\.dev/);
    expect(nachgeschlagen).toEqual([]); // nicht einmal der Name wurde aufgeloest
    expect(sperre().abholen()).toEqual([ziel]);
  });

  it('auch ein verschluckter Fehler macht den Test rot', async () => {
    // So verhaelt sich die Telemetrie der Erweiterung: .catch(() => {}).
    await scheitert((ok) => https.get(ZIEL, ok)).catch(() => undefined);
    expect(() => sperre().pruefe('Gegenprobe')).toThrow(/api\.cachly\.dev:443/);
    expect(() => sperre().pruefe('Gegenprobe')).not.toThrow(); // einmal gemeldet, dann vergessen
  });

  it('gilt auch in Kindprozessen (die Erweiterung und ihre Hooks starten node)', () => {
    const skript = [
      "const dns = require('dns');",
      "dns.lookup = (...a) => { process.stdout.write('NACHGESCHLAGEN '); process.nextTick(a[a.length - 1], new Error('zweite Sperre')); };",
      `require('https').get('${ZIEL}', () => process.exit(0)).on('error', (e) => process.stdout.write(e.message));`,
    ].join('\n');
    const lauf = spawnSync(process.execPath, ['-e', skript], { env: process.env, encoding: 'utf8', timeout: 20_000 });

    expect(lauf.stdout).toMatch(/^Netzsperre: .*api\.cachly\.dev:443/);
    expect(sperre().abholen()).toEqual(['api.cachly.dev:443']);
  });
});

describe('Netzsperre: der eigene Rechner bleibt erreichbar', () => {
  it.each(['127.0.0.1', 'localhost', '::1'])('%s', async (host) => {
    const server = http.createServer((_req, res) => res.end('ok'));
    const startfehler = await new Promise<NodeJS.ErrnoException | undefined>((fertig) => {
      server.once('error', fertig);
      server.listen(0, host, () => fertig(undefined));
    });
    // Nur ein Rechner ohne IPv6-Loopback darf den Fall ::1 auslassen.
    if (host === '::1' && ['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(startfehler?.code ?? '')) return;
    expect(startfehler).toBeUndefined();
    try {
      const port = (server.address() as AddressInfo).port;
      const adresse = `http://${host.includes(':') ? `[${host}]` : host}:${port}/`;
      expect(await (await fetch(adresse)).text()).toBe('ok');
      expect(await scheitert((ok) => http.get(adresse, ok))).toBe('Antwort erhalten');
      expect(sperre().abholen()).toEqual([]);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
