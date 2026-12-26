// Bis 0.14.6 wurde aus jeder Adresse, mit der die Erweiterung nichts anfangen konnte, still
// api.cachly.dev. Diese Tests halten fest: Dorthin fuehrt nur, wer cachly selbst eintraegt
// oder nichts eintraegt.

import { describe, expect, it } from 'vitest';
import * as http from 'http';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DEFAULT_API_URL } from './config';
import { adressHinweis, GESPERRTE_ADRESSE, istPrivaterRechner, leseServerAdresse, nenntEigenenServer } from './serverAdresse';

describe('leseServerAdresse', () => {
  it.each([undefined, null, '', '   ', '\n', DEFAULT_API_URL, `${DEFAULT_API_URL}/`, ' HTTPS://API.cachly.dev:443/ ', 'http://api.cachly.dev'])(
    '%j heisst: der Server von cachly', (eintrag) => {
      expect(leseServerAdresse(eintrag)).toEqual({ art: 'standard', url: DEFAULT_API_URL });
    });

  it.each([
    ['https://brain.example.com', 'https://brain.example.com'],
    ['  https://Brain.Example.com/  ', 'https://brain.example.com'],
    ['https://brain.example.com:8443/cachly//', 'https://brain.example.com:8443/cachly'],
    ['http://localhost:3001', 'http://localhost:3001'],
    ['http://127.0.0.1:3001/', 'http://127.0.0.1:3001'],
    ['http://[::1]:3001', 'http://[::1]:3001'],
    ['http://192.168.1.20:8080', 'http://192.168.1.20:8080'],
    ['http://brain:3001', 'http://brain:3001'],
    ['http://brain.intern:8080', 'http://brain.intern:8080'],
  ])('%s ist ein eigener Server', (eintrag, url) => {
    expect(leseServerAdresse(eintrag)).toEqual({ art: 'eigen', url });
  });

  it('nimmt Anmeldedaten, Anfrage und Anker nicht mit: die Adresse steht spaeter in Projektdateien', () => {
    expect(leseServerAdresse('https://name:geheim@brain.example.com/cachly?token=abc#x'))
      .toEqual({ art: 'eigen', url: 'https://brain.example.com/cachly' });
  });

  it.each([
    ['http://brain.example.com', 'kein-https'],
    ['http://8.8.8.8:8080', 'kein-https'],
    ['htps://brain.example.com', 'keine-adresse'],
    ['brain.example.com', 'keine-adresse'],
    ['brain.example.com:8443', 'keine-adresse'],
    ['localhost:3001', 'keine-adresse'],
    ['https://', 'keine-adresse'],
    ['https://brain example.com', 'keine-adresse'],
    ['ftp://brain.example.com', 'keine-adresse'],
    ['javascript:alert(1)', 'keine-adresse'],
    ['cky_live_VersehentlichHierEingefuegt', 'keine-adresse'],
    [42, 'keine-adresse'],
    [{}, 'keine-adresse'],
    [false, 'keine-adresse'],
  ])('%j ist unbrauchbar und wird NICHT zu api.cachly.dev', (eintrag, grund) => {
    expect(leseServerAdresse(eintrag)).toEqual({ art: 'unbrauchbar', url: GESPERRTE_ADRESSE, grund });
  });
});

describe('die Pruefung im Einstellungsfeld (package.json)', () => {
  const { pattern } = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')).contributes.configuration.properties['cachly.apiUrl'];

  it('laesst jede brauchbare Adresse durch und haelt nur auf, was auch die Erweiterung ablehnt', () => {
    const erlaubt = new RegExp(pattern);
    for (const a of ['', ' ', DEFAULT_API_URL, 'https://brain.example.com/cachly', 'http://192.168.1.20:8080', 'http://[::1]:3001']) {
      expect(erlaubt.test(a), a).toBe(true);
    }
    for (const a of ['brain.example.com', 'htps://brain.example.com', 'cky_live_abc', 'localhost:3001']) {
      expect(erlaubt.test(a), a).toBe(false);
      expect(leseServerAdresse(a).art, a).toBe('unbrauchbar');
    }
  });
});

describe('nenntEigenenServer: Einstellungen, aus denen VS Code die Adresse nicht liest', () => {
  it.each([
    '{ "cachly.instanceId": "x", "cachly.apiUrl": "https://brain.example.com" }',
    '\uFEFF{\r\n  // Team\r\n  "cachly.apiUrl" : "http://192.168.1.20:8080",\r\n}',
    '{ "folders": [], "settings": { "cachly.apiUrl": "https://brain.example.com" } }', // *.code-workspace
    '{ "cachly.apiUrl": "brain.example.com" }', // ein Tippfehler, gemeint ist trotzdem ein eigener
    '{ "editor.tabSize": 2 "cachly.apiUrl": "https://brain.example.com" }', // ein Komma fehlt, VS Code liest es trotzdem
  ])('%s: ja', (text) => expect(nenntEigenenServer(text)).toBe(true));

  it.each([
    '', '{}', 'kein json', '{ "cachly.apiUrl": "" }', '{ "cachly.apiUrl": null }',
    `{ "cachly.apiUrl": "${DEFAULT_API_URL}/" }`, '{ "cachly.apiUrl": "https:\\/\\/api.cachly.dev" }',
    '{\n  // "cachly.apiUrl": "https://brain.example.com"\n}', '{ /* "cachly.apiUrl": "https://brain.example.com" */ }',
    '{ "cachly.apiUrlAlt": "https://brain.example.com", "x": "cachly.apiUrl" }',
  ])('%s: nein', (text) => expect(nenntEigenenServer(text)).toBe(false));
});

describe('die gesperrte Adresse', () => {
  it('ist nicht leer: ein leeres CACHLY_API_URL gilt den Hooks als "nicht gesetzt"', () => {
    expect(GESPERRTE_ADRESSE.trim()).not.toBe('');
  });

  // Die Netzsperre (__fixtures__/netzsperre.setup.ts) macht den Test rot, sobald doch etwas hinausgeht.
  it('laesst sich nicht erreichen: weder mit fetch (Hooks, MCP-Server) noch mit http (Erweiterung)', async () => {
    await expect(fetch(`${GESPERRTE_ADRESSE}/api/v1/instances`)).rejects.toThrow();
    expect(() => http.request(`${GESPERRTE_ADRESSE}/api/v1/instances`)).toThrow(/Protocol/);
  });
});

describe('istPrivaterRechner (http:// ohne s)', () => {
  it.each([
    'localhost', 'app.localhost', '127.0.0.1', '127.8.9.1', '0.0.0.0', '10.0.0.5', '172.16.0.1', '172.31.255.255',
    '192.168.178.1', '169.254.10.10', '100.64.0.1', '[::1]', '[fd12:3456::1]', '[fe80::1]', '[::ffff:10.0.0.1]',
    'brain', 'brain.local', 'brain.lan.', 'brain.internal', 'nas.home.arpa', 'cachly.test',
  ])('%s ist im eigenen Netz', (rechner) => expect(istPrivaterRechner(rechner)).toBe(true));

  it.each([
    '', '8.8.8.8', '172.32.0.1', '192.169.0.1', '100.128.0.1', '11.0.0.1', '[2001:4860:4860::8888]', '[::ffff:8.8.8.8]',
    'example.com', 'brain.example.com', 'localhost.example.com', 'internal.example.com', '10.0.0.1.example.com', 'brainlocal.com',
  ])('%s ist im Internet', (rechner) => expect(istPrivaterRechner(rechner)).toBe(false));

  it('eine verkleidete Loopback-Adresse zaehlt als das, was sie ist', () => {
    expect(leseServerAdresse('http://2130706433:3001')).toEqual({ art: 'eigen', url: 'http://127.0.0.1:3001' });
    expect(leseServerAdresse('http://0x08080808')).toMatchObject({ art: 'unbrauchbar' });
  });
});

describe('adressHinweis', () => {
  it('sagt je Grund, was falsch ist, und immer, dass nichts gesendet wird', () => {
    expect(adressHinweis('kein-https')).toMatch(/http:\/\/.*only for localhost and private networks/);
    expect(adressHinweis('keine-adresse')).toMatch(/has to start with https:\/\//);
    expect(adressHinweis('nur-im-projekt')).toMatch(/project or its container.*only from your user settings/);
    for (const grund of ['kein-https', 'keine-adresse', 'nur-im-projekt'] as const) expect(adressHinweis(grund)).toMatch(/cachly sends nothing/);
  });
});
