// Native VS Code MCP Server Definition Provider (VS Code 1.99+ Copilot Agent Mode).
// Registers https://mcp.cachly.dev/mcp directly: no npx cold start and no config
// files written into the repository. (A start time was never measured, so none is claimed.)
// Gracefully degrades to no-op on VS Code < 1.99 or test mocks without vscode.lm.
//
// ── Eigener Server (26.12.2026) ──────────────────────────────────────────────
//
// mcp.cachly.dev gehoert cachly. Bis 0.14.6 bekam er den Schluessel aus `cachly.apiKey` auch
// dann, wenn `cachly.apiUrl` auf einen eigenen Server zeigte: Copilot und Cursor schickten ihn
// in jeder Anfrage mit. Mit einem eigenen Server startet jetzt der MCP-Server auf diesem
// Rechner (npx, derselbe Eintrag wie in `.mcp.json`) und spricht nur mit ihm.

import { cachlyMcpEintrag, type McpJsonEintrag } from './mcpJson';
import type { ServerAdresse } from './serverAdresse';

export const REMOTE_MCP_URL = 'https://mcp.cachly.dev/mcp';
export const MCP_PROVIDER_ID = 'cachly.brain.remoteMcp';

export interface RemoteMcpSpec {
  label: string;
  uri: string;
  headers: Record<string, string>;
  version: string;
}

export function buildRemoteMcpSpec(
  apiKey: string | undefined,
  instanceId: string | undefined,
  extensionVersion: string,
  mcpUrl: string = REMOTE_MCP_URL,
): RemoteMcpSpec | null {
  const key = (apiKey ?? '').trim();
  if (!key) return null;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
  };
  const inst = (instanceId ?? '').trim();
  if (inst) {
    headers['X-Cachly-Instance'] = inst;
  }
  return {
    label: 'Cachly Team Brain (EU)',
    uri: mcpUrl,
    headers,
    version: extensionVersion,
  };
}

/**
 * Der MCP-Server auf diesem Rechner. Kein Schluessel: Er liest ihn beim Start aus
 * ~/.cachly/credentials.json, wie jeder Server aus `.mcp.json`.
 */
export interface LokalerMcpSpec extends McpJsonEintrag {
  label: string;
  version: string;
}

export type McpSpec = RemoteMcpSpec | LokalerMcpSpec;

export const istLokal = (spec: McpSpec): spec is LokalerMcpSpec => 'command' in spec;

/** Was Copilot und Cursor starten. Zu mcp.cachly.dev fuehrt nur der Server von cachly. */
export function buildMcpSpec(
  apiKey: string | undefined,
  instanceId: string | undefined,
  extensionVersion: string,
  server: ServerAdresse,
): McpSpec | null {
  if (server.art === 'standard') return buildRemoteMcpSpec(apiKey, instanceId, extensionVersion);
  if (server.art === 'unbrauchbar' || !(apiKey ?? '').trim()) return null;
  const { env, ...start } = cachlyMcpEintrag(server.url, (instanceId ?? '').trim());
  if (!env.CACHLY_BRAIN_INSTANCE_ID) delete env.CACHLY_BRAIN_INSTANCE_ID;
  return { label: 'Cachly Brain (your server)', ...start, env, version: extensionVersion };
}

interface VscodeLikeForMcp {
  Uri?: { parse: (u: string) => unknown };
  EventEmitter?: new <T>() => { event: unknown; fire: (v: T) => void; dispose: () => void };
  McpHttpServerDefinition?: new (
    label: string,
    uri: unknown,
    headers?: Record<string, string>,
    version?: string,
  ) => unknown;
  McpStdioServerDefinition?: new (
    label: string,
    command: string,
    args?: string[],
    env?: Record<string, string>,
    version?: string,
  ) => unknown;
  lm?: {
    registerMcpServerDefinitionProvider?: (
      id: string,
      provider: {
        onDidChangeMcpServerDefinitions?: unknown;
        provideMcpServerDefinitions: () => unknown[];
      },
    ) => { dispose: () => void };
  };
}

export interface RegisteredMcpProvider {
  registered: boolean;
  refresh: () => void;
  dispose: () => void;
}

export function registerNativeMcpProvider(
  vs: unknown,
  getSpec: () => McpSpec | null,
): RegisteredMcpProvider {
  try {
    const api = vs as VscodeLikeForMcp | undefined;
    const register = api?.lm?.registerMcpServerDefinitionProvider;
    const HttpDef = api?.McpHttpServerDefinition;
    const parseUri = api?.Uri?.parse;
    if (typeof register !== 'function' || typeof HttpDef !== 'function' || typeof parseUri !== 'function') {
      return { registered: false, refresh: () => {}, dispose: () => {} };
    }

    const emitter = api?.EventEmitter ? new api.EventEmitter<void>() : null;
    const disposable = register(MCP_PROVIDER_ID, {
      onDidChangeMcpServerDefinitions: emitter?.event,
      provideMcpServerDefinitions: () => {
        const spec = getSpec();
        if (!spec) return [];
        if (istLokal(spec)) {
          const StdioDef = api?.McpStdioServerDefinition;
          return typeof StdioDef === 'function' ? [new StdioDef(spec.label, spec.command, spec.args, spec.env, spec.version)] : [];
        }
        return [new HttpDef(spec.label, parseUri(spec.uri), spec.headers, spec.version)];
      },
    });

    return {
      registered: true,
      refresh: () => emitter?.fire(undefined),
      dispose: () => {
        try { disposable.dispose(); } catch { /* ignore */ }
        try { emitter?.dispose(); } catch { /* ignore */ }
      },
    };
  } catch {
    return { registered: false, refresh: () => {}, dispose: () => {} };
  }
}
