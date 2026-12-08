import { describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { installiereCopilotHooks } from './projektHooks';
import { buildCopilotHook, mergeCopilotHooks } from '../../../mcp/src/ambient-hooks';

const ordner = () => fs.mkdtempSync(path.join(os.tmpdir(), 'copilot-hooks-'));
const lies = (r: string, n: string) => fs.readFileSync(path.join(r, '.github', 'hooks', n), 'utf8');
const buendel = () => {
  const p = path.join(ordner(), 'cachly-ambient-einblendung.mjs');
  fs.writeFileSync(p, '// buendel\n');
  return p;
};

describe('installiereCopilotHooks', () => {
  it('schreibt Skript und Konfiguration wie setup im MCP-Paket', async () => {
    const a = ordner();
    await installiereCopilotHooks(a, 'abc-123', buendel());
    expect(lies(a, 'cachly-ambient-copilot.mjs')).toBe(buildCopilotHook({ instanceId: 'abc-123' }) + String.fromCharCode(10));
    expect(JSON.parse(lies(a, 'cachly-ambient.json'))).toEqual(mergeCopilotHooks({}).datei);
  });

  it('behaelt fremde Eintraege und verdoppelt beim zweiten Lauf nichts', async () => {
    const r = ordner();
    fs.mkdirSync(path.join(r, '.github', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(r, '.github', 'hooks', 'cachly-ambient.json'),
      JSON.stringify({ version: 1, hooks: { sessionStart: [{ command: 'echo fremd' }] } }));
    const q = buendel();
    await installiereCopilotHooks(r, 'abc', q);
    await installiereCopilotHooks(r, 'abc', q);
    expect(JSON.parse(lies(r, 'cachly-ambient.json')).hooks.sessionStart).toHaveLength(2);
  });

  it('laesst eine unlesbare Datei unberuehrt', async () => {
    const r = ordner();
    fs.mkdirSync(path.join(r, '.github', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(r, '.github', 'hooks', 'cachly-ambient.json'), '{ kaputt');
    await installiereCopilotHooks(r, 'abc', buendel());
    expect(lies(r, 'cachly-ambient.json')).toBe('{ kaputt');
    expect(fs.existsSync(path.join(r, '.github', 'hooks', 'cachly-ambient-copilot.mjs'))).toBe(false);
  });
});
