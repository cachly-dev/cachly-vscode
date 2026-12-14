// Windsurf liest MCP-Server nur aus ~/.codeium/windsurf/mcp_config.json
// (belegt in sdk/mcp/src/projektdateien.ts und an der installierten 1.99.3).
// Die Erweiterung schrieb bisher nur Projektdateien: keine KI-Verbindung.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bindeWindsurfAn, windsurfMcpPfad } from './windsurfMcp';

const API = 'https://api.cachly.dev';
const BRAIN = '8e03addd-a2d9-406e-bcbb-d6d8c938a3d0';

let heim: string;
beforeEach(() => { heim = mkdtempSync(join(tmpdir(), 'cachly-windsurf-')); });
afterEach(() => { rmSync(heim, { recursive: true, force: true }); });

const richteWindsurfEin = () => mkdirSync(join(heim, '.codeium', 'windsurf'), { recursive: true });
const datei = () => readFileSync(windsurfMcpPfad(heim), 'utf8');

describe('bindeWindsurfAn', () => {
  it('schreibt den cachly-Server, ohne Schluessel', async () => {
    richteWindsurfEin();
    expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('geschrieben');
    expect(JSON.parse(datei()).mcpServers.cachly).toEqual({
      command: 'npx',
      args: ['-y', '@cachly-dev/mcp-server@latest'],
      env: { CACHLY_API_URL: API, CACHLY_BRAIN_INSTANCE_ID: BRAIN },
    });
    expect(datei()).not.toContain('cky_');
  });

  it('laesst andere Server stehen', async () => {
    richteWindsurfEin();
    writeFileSync(windsurfMcpPfad(heim), JSON.stringify({ mcpServers: { github: { command: 'gh' } } }));
    expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('geschrieben');
    expect(Object.keys(JSON.parse(datei()).mcpServers).sort()).toEqual(['cachly', 'github']);
  });

  it('ueberschreibt keinen vorhandenen cachly-Eintrag', async () => {
    richteWindsurfEin();
    const eigener = JSON.stringify({ mcpServers: { cachly: { command: 'node', args: ['meins.js'] } } });
    writeFileSync(windsurfMcpPfad(heim), eigener);
    expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('schon-da');
    expect(datei()).toBe(eigener);
  });

  it('fasst eine Datei nicht an, die sich nicht verlustfrei lesen laesst', async () => {
    richteWindsurfEin();
    for (const kaputt of ['{ "mcpServers": { ', '// meine Notiz\n{ "mcpServers": {} }']) {
      writeFileSync(windsurfMcpPfad(heim), kaputt);
      expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('kaputt');
      expect(datei()).toBe(kaputt);
    }
  });

  // Beim Start fragen zwei Wege fast gleichzeitig: keiner darf eine halbe Datei
  // lesen, und was diese Sitzung selbst schrieb, heisst nicht "schon-da".
  it('zwei Aufrufe beim Start: ein Eintrag, das Ergebnis bleibt "geschrieben"', async () => {
    richteWindsurfEin();
    const beide = await Promise.all([bindeWindsurfAn(heim, API, BRAIN), bindeWindsurfAn(heim, API, BRAIN)]);
    expect(beide).toEqual(['geschrieben', 'geschrieben']);
    expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('geschrieben');
    expect(readdirSync(join(heim, '.codeium', 'windsurf'))).toEqual(['mcp_config.json']);
  });

  it('ohne Windsurf-Ordner entsteht nichts', async () => {
    expect(await bindeWindsurfAn(heim, API, BRAIN)).toBe('kein-windsurf');
    expect(existsSync(join(heim, '.codeium'))).toBe(false);
  });
});
