// Native VS Code MCP Server Definition Provider (VS Code 1.99+ Copilot Agent Mode).
// Registers https://mcp.cachly.dev/mcp directly: no npx cold start and no config
// files written into the repository. (A start time was never measured, so none is claimed.)
// Gracefully degrades to no-op on VS Code < 1.99 or test mocks without vscode.lm.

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

interface VscodeLikeForMcp {
  Uri?: { parse: (u: string) => unknown };
  EventEmitter?: new <T>() => { event: unknown; fire: (v: T) => void; dispose: () => void };
  McpHttpServerDefinition?: new (
    label: string,
    uri: unknown,
    headers?: Record<string, string>,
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
  getSpec: () => RemoteMcpSpec | null,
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
