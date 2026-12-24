import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { AMBIENT_SCRIPT_NAMES, buildAmbientHook, buildAmbientSettingsHooks, mergeAmbientSettings, type AmbientHookPaths } from './ambient';
import { parseJsonc } from './config';
import { cachlyServerEintrag, fuegeCachlyEin } from './copilotMcp';
import { fuegeInMcpJsonEin } from './mcpJson';
import { installiereAmbientHooks } from './projektHooks';

// Power-Developer-Lauf 24.12.2026: Die Erweiterung schreibt in Dateien des
// Nutzers. Sie darf nichts verdoppeln, verfaelschen oder loeschen.

const INSTANZ = '11111111-2222-3333-4444-555555555555';
const BUENDEL = path.resolve(__dirname, '../../hooks/cachly-ambient-einblendung.mjs');
const wurzeln: string[] = [];
function projekt(settings?: string): { root: string; datei: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly nutzer Müller '));
  wurzeln.push(root);
  const datei = path.join(root, '.claude', 'settings.json');
  if (settings !== undefined) {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    fs.writeFileSync(datei, settings);
  }
  return { root, datei };
}
afterEach(() => { for (const w of wurzeln.splice(0)) fs.rmSync(w, { recursive: true, force: true }); });

describe('parseJsonc', () => {
  it('laesst Kommas in Zeichenketten in Ruhe', () => {
    expect(parseJsonc('{"a":["Bash(echo [x,])","{y, }"],}')).toEqual({ a: ['Bash(echo [x,])', '{y, }'] });
  });
  it('liest Dateien mit Byte-Order-Marke', () => {
    expect(parseJsonc('\ufeff{"a":1}')).toEqual({ a: 1 });
  });
});

describe('.claude/settings.json', () => {
  it('mit Kommentaren bleibt die Datei, wie sie ist', async () => {
    const roh = '{\n  // unsere Rechte, bitte nicht anfassen\n  "permissions": { "allow": ["Bash(ls)"] }\n}\n';
    const { root, datei } = projekt(roh);
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    expect(fs.readFileSync(datei, 'utf8')).toBe(roh);
  });

  it('mit Byte-Order-Marke werden die Hooks eingetragen, die Rechte bleiben', async () => {
    const { root, datei } = projekt('\ufeff{"permissions":{"allow":["Bash(echo [x,])"]}}');
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    const s = JSON.parse(fs.readFileSync(datei, 'utf8'));
    expect(s.permissions.allow).toEqual(['Bash(echo [x,])']);
    expect(Object.keys(s.hooks)).toContain('SessionStart');
  });

  it.each(['[]', '{"hooks":[]}', '{"hooks":{"Stop":{"command":"meins"}}}'])('%s: nicht ueberschreiben', async (roh) => {
    const { root, datei } = projekt(roh);
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    expect(fs.readFileSync(datei, 'utf8')).toBe(roh);
  });

  it('ein eigener Hook in unserer Gruppe: unserer laeuft genau einmal, seiner bleibt', () => {
    const pfade = Object.fromEntries(Object.entries(AMBIENT_SCRIPT_NAMES)
      .map(([e, n]) => [e, `\${CLAUDE_PROJECT_DIR}/.claude/hooks/${n}`])) as AmbientHookPaths;
    const hooks = buildAmbientSettingsHooks(pfade);
    hooks.Stop[0].hooks.push({ type: 'command', command: 'say fertig' });
    const { settings } = mergeAmbientSettings({ hooks }, pfade);
    const befehle = settings.hooks!.Stop.flatMap((g) => g.hooks).map((h) => h.command);
    expect(befehle.filter((b) => b.includes('cachly-ambient-stop'))).toHaveLength(1);
    expect(befehle).toContain('say fertig');
  });
});

describe('MCP-Dateien', () => {
  it('.vscode/mcp.json mit Byte-Order-Marke gilt nicht als kaputt', () => {
    const r = fuegeCachlyEin('\ufeff{"servers":{"github":{"command":"gh"}}}', cachlyServerEintrag(INSTANZ));
    expect(r.zustand).toBe('ergaenzt');
    expect(Object.keys(JSON.parse((r as { text: string }).text).servers)).toEqual(['github', 'cachly']);
  });

  it('.mcp.json: eigenes env und eigener Startbefehl am cachly-Eintrag bleiben', () => {
    const alt = JSON.stringify({ mcpServers: { cachly: {
      command: 'cmd', args: ['/c', 'npx', '-y', '@cachly-dev/mcp-server@latest'],
      env: { CACHLY_POSTFACH_NAME: 'heinrich', CACHLY_JWT: 'cky_live_alt' }, disabled: false,
    } } });
    const e = JSON.parse(fuegeInMcpJsonEin(alt, 'https://api.cachly.dev', INSTANZ)!).mcpServers.cachly;
    expect(e.command).toBe('cmd');
    expect(e.args[0]).toBe('/c');
    expect(e.disabled).toBe(false);
    expect(e.env).toEqual({ CACHLY_POSTFACH_NAME: 'heinrich', CACHLY_API_URL: 'https://api.cachly.dev', CACHLY_BRAIN_INSTANCE_ID: INSTANZ });
  });

  it('.mcp.json: ein alter Remote-Eintrag wird ersetzt, nicht vermischt', () => {
    const alt = JSON.stringify({ mcpServers: { cachly: { type: 'http', url: 'https://mcp.cachly.dev/mcp', headers: { Authorization: 'Bearer cky_live_alt' } } } });
    const text = fuegeInMcpJsonEin(alt, 'https://api.cachly.dev', INSTANZ)!;
    expect(Object.keys(JSON.parse(text).mcpServers.cachly).sort()).toEqual(['args', 'command', 'env']);
    expect(text).not.toContain('cky_live_alt');
  });

  it('.mcp.json: "mcpServers" als Liste wird nicht still geleert', () => {
    expect(fuegeInMcpJsonEin('{"mcpServers":[{"name":"meiner"}]}', 'https://api.cachly.dev', INSTANZ)).toBeUndefined();
  });
});

describe('eigene API-Adresse im Hook', () => {
  it('steht im Skript und ueberlebt ein Neuschreiben ohne Adresse', async () => {
    const zeile = "process.env.CACHLY_API_URL ||= 'https://cachly.firma.example';";
    expect(buildAmbientHook('Stop', INSTANZ, 'https://cachly.firma.example/')).toContain(zeile);
    expect(buildAmbientHook('Stop', INSTANZ, 'https://api.cachly.dev')).not.toContain('CACHLY_API_URL');
    const { root } = projekt();
    await installiereAmbientHooks(root, INSTANZ, BUENDEL, undefined, 'https://cachly.firma.example');
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    expect(fs.readFileSync(path.join(root, '.claude/hooks/cachly-ambient-stop.mjs'), 'utf8')).toContain(zeile);
  });
});
