// Cursor bekommt die KI-Verbindung ueber seine eigene Schnittstelle.
//
// Belegt am installierten Cursor 3.32.25 (14.12.2026): Cursor verwirft
// vscode.lm.registerMcpServerDefinitionProvider mit der Warnung "not supported"
// und liest .mcp.json nicht. Ohne vscode.cursor.mcp.registerServer haben
// Cursor-Nutzer der Erweiterung gar keine MCP-Verbindung.

import { describe, it, expect, vi } from 'vitest';
import { erzeugeCursorAnbindung } from './cursorMcp';
import { buildMcpSpec, buildRemoteMcpSpec, REMOTE_MCP_URL } from './mcpProvider';
import { leseServerAdresse } from './serverAdresse';

function cursor() {
  const registerServer = vi.fn();
  const unregisterServer = vi.fn();
  return { vs: { cursor: { mcp: { registerServer, unregisterServer } } }, registerServer, unregisterServer };
}

const spec = (key = 'cky_live_abc', brain = 'inst-1') => buildRemoteMcpSpec(key, brain, '0.14.5');

describe('erzeugeCursorAnbindung', () => {
  it('meldet den gehosteten Server mit Schluessel und Brain an', () => {
    const c = cursor();
    const a = erzeugeCursorAnbindung(c.vs, () => spec(), () => false);
    expect(a.verfuegbar).toBe(true);
    a.refresh();
    expect(c.registerServer).toHaveBeenCalledWith({
      name: 'cachly',
      server: {
        url: REMOTE_MCP_URL,
        headers: { Authorization: 'Bearer cky_live_abc', 'X-Cachly-Instance': 'inst-1' },
      },
    });
    expect(a.zustand()).toBe('angemeldet');
  });

  it('eigener Server: nimmt die Anmeldung bei mcp.cachly.dev zurueck und startet einen lokalen Prozess', () => {
    const c = cursor();
    let apiUrl = '';
    const a = erzeugeCursorAnbindung(c.vs, () => buildMcpSpec('cky_live_abc', 'inst-1', '0.14.7', leseServerAdresse(apiUrl)), () => false);
    a.refresh();
    expect(c.registerServer.mock.lastCall?.[0].server.url).toBe(REMOTE_MCP_URL);

    apiUrl = 'https://brain.example.com';
    a.refresh();
    expect(c.unregisterServer).toHaveBeenCalledTimes(1);
    expect(c.registerServer).toHaveBeenLastCalledWith({
      name: 'cachly',
      server: {
        command: 'npx',
        args: ['-y', '@cachly-dev/mcp-server@latest'],
        env: { CACHLY_API_URL: 'https://brain.example.com', CACHLY_BRAIN_INSTANCE_ID: 'inst-1' },
      },
    });

    apiUrl = 'brain.example.com'; // Tippfehler: gar kein Server, nicht wieder der von cachly
    a.refresh();
    expect(c.unregisterServer).toHaveBeenCalledTimes(2);
    expect(c.registerServer).toHaveBeenCalledTimes(2);
  });

  it('meldet nur neu an, wenn sich Schluessel oder Brain aendern', () => {
    const c = cursor();
    let brain = 'inst-1';
    const a = erzeugeCursorAnbindung(c.vs, () => spec('cky_live_abc', brain), () => false);
    a.refresh();
    a.refresh();
    expect(c.registerServer).toHaveBeenCalledTimes(1);
    brain = 'inst-2';
    a.refresh();
    expect(c.registerServer).toHaveBeenCalledTimes(2);
    expect(c.unregisterServer).toHaveBeenCalledWith('cachly');
  });

  it('ohne Schluessel meldet es nichts an und nimmt eine alte Anmeldung zurueck', () => {
    const c = cursor();
    let key = 'cky_live_abc';
    const a = erzeugeCursorAnbindung(c.vs, () => spec(key), () => false);
    a.refresh();
    key = '';
    a.refresh();
    expect(c.unregisterServer).toHaveBeenCalledWith('cachly');
    expect(a.zustand()).toBe('kein-schluessel');
  });

  it('hat der Nutzer schon einen eigenen cachly-Eintrag, bleibt es bei dem einen', () => {
    const c = cursor();
    const a = erzeugeCursorAnbindung(c.vs, () => spec(), () => true);
    a.refresh();
    expect(c.registerServer).not.toHaveBeenCalled();
    expect(a.zustand()).toBe('eigener-eintrag');
  });

  it('dispose nimmt die Anmeldung zurueck', () => {
    const c = cursor();
    const a = erzeugeCursorAnbindung(c.vs, () => spec(), () => false);
    a.refresh();
    a.dispose();
    expect(c.unregisterServer).toHaveBeenCalledWith('cachly');
  });

  it('in VS Code gibt es die Schnittstelle nicht: nichts passiert', () => {
    const a = erzeugeCursorAnbindung({ lm: {} }, () => spec(), () => false);
    expect(a.verfuegbar).toBe(false);
    a.refresh();
    a.dispose();
    expect(a.zustand()).toBe('kein-cursor');
  });

  it('wirft Cursor beim Anmelden, stuerzt die Erweiterung nicht ab', () => {
    const c = cursor();
    c.registerServer.mockImplementation(() => { throw new Error('kaputt'); });
    const a = erzeugeCursorAnbindung(c.vs, () => spec(), () => false);
    expect(() => a.refresh()).not.toThrow();
    expect(a.zustand()).toBe('fehler');
  });
});
