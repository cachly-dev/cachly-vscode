import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { buildRemoteMcpSpec, MCP_PROVIDER_ID, registerNativeMcpProvider, REMOTE_MCP_URL } from './mcpProvider';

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

  it('declares MCP_PROVIDER_ID in sdk/vscode/package.json contributes.mcpServerDefinitionProviders', () => {
    const pkg = JSON.parse(readFileSync(resolve(__dirname, '..', '..', 'package.json'), 'utf8')) as {
      contributes?: { mcpServerDefinitionProviders?: Array<{ id: string; label?: string }> };
    };
    const providers = pkg.contributes?.mcpServerDefinitionProviders ?? [];
    expect(providers.some((p) => p.id === MCP_PROVIDER_ID)).toBe(true);
  });
});
