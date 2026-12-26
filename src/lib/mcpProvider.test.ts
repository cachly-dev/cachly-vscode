import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { buildMcpSpec, buildRemoteMcpSpec, MCP_PROVIDER_ID, registerNativeMcpProvider, REMOTE_MCP_URL } from './mcpProvider';
import { leseServerAdresse } from './serverAdresse';

describe('mcpProvider', () => {
  it('returns null when no API key is configured', () => {
    expect(buildRemoteMcpSpec('', 'inst-1', '0.12.26')).toBeNull();
  });

  it('builds Bearer + X-Cachly-Instance headers for https://mcp.cachly.dev/mcp', () => {
    const spec = buildRemoteMcpSpec('cky_live_abc', 'inst-1', '0.12.26');
    expect(spec).toEqual({
      label: 'Cachly Team Brain (EU)',
      uri: REMOTE_MCP_URL,
      headers: {
        Authorization: 'Bearer cky_live_abc',
        'X-Cachly-Instance': 'inst-1',
      },
      version: '0.12.26',
    });
  });

  it('degrades gracefully to no-op on VS Code without vscode.lm MCP API', () => {
    const res = registerNativeMcpProvider({}, () => null);
    expect(res.registered).toBe(false);
    expect(() => res.refresh()).not.toThrow();
    expect(() => res.dispose()).not.toThrow();
  });

  it('registers McpHttpServerDefinition when vscode.lm API is present and refreshes on change', () => {
    let capturedProvider: { provideMcpServerDefinitions: () => unknown[] } | undefined;
    const dispose = vi.fn();
    const fired = vi.fn();

    class FakeHttpDef {
      constructor(
        public label: string,
        public uri: unknown,
        public headers?: Record<string, string>,
        public version?: string,
      ) {}
    }
    class FakeEmitter {
      event = {};
      fire = fired;
      dispose = vi.fn();
    }

    const fakeVs = {
      Uri: { parse: (u: string) => ({ toString: () => u }) },
      EventEmitter: FakeEmitter,
      McpHttpServerDefinition: FakeHttpDef,
      lm: {
        registerMcpServerDefinitionProvider: (_id: string, provider: typeof capturedProvider) => {
          capturedProvider = provider;
          return { dispose };
        },
      },
    };

    const handle = registerNativeMcpProvider(fakeVs, () =>
      buildRemoteMcpSpec('cky_live_xyz', 'brain-99', '0.12.27'),
    );
    expect(handle.registered).toBe(true);
    const defs = capturedProvider!.provideMcpServerDefinitions() as FakeHttpDef[];
    expect(defs).toHaveLength(1);
    expect(defs[0].label).toBe('Cachly Team Brain (EU)');
    expect(defs[0].headers?.['X-Cachly-Instance']).toBe('brain-99');

    handle.refresh();
    expect(fired).toHaveBeenCalledTimes(1);
    handle.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('gibt VS Code fuer einen eigenen Server einen lokalen Prozess, nie eine Adresse im Netz', () => {
    let anbieter: { provideMcpServerDefinitions: () => unknown[] } | undefined;
    class Http { constructor(public label: string, public uri: unknown) {} }
    class Stdio {
      constructor(public label: string, public command: string, public args?: string[], public env?: Record<string, string>, public version?: string) {}
    }
    const vs = {
      Uri: { parse: (u: string) => u },
      McpHttpServerDefinition: Http,
      McpStdioServerDefinition: Stdio as unknown,
      lm: { registerMcpServerDefinitionProvider: (_id: string, a: typeof anbieter) => { anbieter = a; return { dispose: () => {} }; } },
    };
    const spec = () => buildMcpSpec('cky_live_xyz', 'brain-99', '0.14.7', leseServerAdresse('https://brain.example.com'));
    registerNativeMcpProvider(vs, spec);
    expect(anbieter!.provideMcpServerDefinitions()).toEqual([
      new Stdio('Cachly Brain (your server)', 'npx', ['-y', '@cachly-dev/mcp-server@latest'],
        { CACHLY_API_URL: 'https://brain.example.com', CACHLY_BRAIN_INSTANCE_ID: 'brain-99' }, '0.14.7'),
    ]);
    // Ein VS Code ohne McpStdioServerDefinition: lieber kein Server als der von cachly.
    vs.McpStdioServerDefinition = undefined;
    registerNativeMcpProvider(vs, spec);
    expect(anbieter!.provideMcpServerDefinitions()).toEqual([]);
  });

  it('declares MCP_PROVIDER_ID in sdk/vscode/package.json contributes.mcpServerDefinitionProviders', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', '..', 'package.json'), 'utf8')) as {
      contributes?: { mcpServerDefinitionProviders?: Array<{ id: string; label?: string }> };
    };
    const providers = pkg.contributes?.mcpServerDefinitionProviders ?? [];
    expect(providers.some((p) => p.id === MCP_PROVIDER_ID)).toBe(true);
  });
});

// Bis 0.14.6 ging der Schluessel eines eigenen Servers in jeder Anfrage an mcp.cachly.dev.
describe('buildMcpSpec: welcher Server', () => {
  const bau = (apiUrl: unknown, key = 'cky_live_abc') => buildMcpSpec(key, 'inst-1', '0.14.7', leseServerAdresse(apiUrl));

  it('nur der Server von cachly fuehrt zu mcp.cachly.dev', () => {
    expect(bau('')).toEqual(buildRemoteMcpSpec('cky_live_abc', 'inst-1', '0.14.7'));
    for (const a of ['https://brain.example.com', 'http://localhost:3001', 'http://brain.intern:8080']) {
      expect(JSON.stringify(bau(a)), a).not.toContain('cachly.dev"');
      expect(bau(a), a).toMatchObject({ command: 'npx', env: { CACHLY_API_URL: a } });
    }
  });

  it('der Schluessel steht nicht im lokalen Eintrag: der Server liest ihn im Heimordner', () => {
    expect(JSON.stringify(bau('https://brain.example.com'))).not.toContain('cky_');
  });

  it('eine unbrauchbare Adresse und ein fehlender Schluessel melden nichts an', () => {
    expect(bau('htps://brain.example.com')).toBeNull();
    expect(bau('http://brain.example.com')).toBeNull();
    expect(bau('https://brain.example.com', ' ')).toBeNull();
  });

  it('ohne Brain bleibt die Kennung weg, statt leer dazustehen', () => {
    const spec = buildMcpSpec('cky_live_abc', '', '0.14.7', leseServerAdresse('https://brain.example.com'));
    expect(spec).toMatchObject({ env: { CACHLY_API_URL: 'https://brain.example.com' } });
    expect(JSON.stringify(spec)).not.toContain('CACHLY_BRAIN_INSTANCE_ID');
  });
});
