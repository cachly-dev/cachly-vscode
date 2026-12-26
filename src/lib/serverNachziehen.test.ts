// Vorhandene Projekte bekommen den eigenen Server: welche Dateien, welche nicht.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { alleDateien, altesHookSkript, alterGitHook, dateienMit, INSTANZ, SCHLUESSEL } from './__fixtures__/altprojekt';
import { AMBIENT_SCRIPT_NAMES, buildAmbientHook, HOOK_BUENDEL } from './ambient';
import { buildClsPostCommitHook } from './config';
import { installiereAmbientHooks, installiereClsHook, installiereCopilotHooks } from './projektHooks';
import { GESPERRTE_ADRESSE, leseServerAdresse } from './serverAdresse';
import { nachzugText, zieheServerNach, type NachzugEingabe } from './serverNachziehen';

const BUENDEL = fileURLToPath(new URL(`../../hooks/${HOOK_BUENDEL}`, import.meta.url));
const EIGEN = 'https://brain.example.com';
const ANDERER_KEY = 'cky_live_AndererKontoMitAnderemSchluessel';

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-nachziehen-'));
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, '.git', 'config'), '[core]\n\tbare = false\n');
});
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

const schreibe = (rel: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
};
const lies = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const relativ = (dateien: string[]) => dateien.map((d) => path.relative(root, d).replace(/\\/g, '/')).sort();
const ziehe = (e: Partial<NachzugEingabe> = {}) => zieheServerNach({
  ordner: [root], server: leseServerAdresse(EIGEN), instanzen: () => [INSTANZ], eigenerSchluessel: SCHLUESSEL, heimSchluessel: SCHLUESSEL, ...e,
});

/** So liess 0.14.6 ein Projekt zurueck: nirgends eine Adresse, in `.mcp.json` die von cachly. */
async function projektAus0146(): Promise<void> {
  await installiereAmbientHooks(root, INSTANZ, BUENDEL);
  await installiereCopilotHooks(root, INSTANZ, BUENDEL);
  await installiereClsHook(root, INSTANZ);
  schreibe('.mcp.json', JSON.stringify({ mcpServers: { cachly: { command: 'npx', args: [], env: { CACHLY_API_URL: 'https://api.cachly.dev', CACHLY_BRAIN_INSTANCE_ID: INSTANZ } } } }));
  schreibe('.github/workflows/cachly.yml', `steps:\n  - uses: cachly-dev/cachly-action@v1\n    with:\n      api-key: x\n      instance-id: ${INSTANZ}\n`);
}

const ALLE = [
  ...Object.values(AMBIENT_SCRIPT_NAMES).map((n) => `.claude/hooks/${n}`),
  '.git/hooks/post-commit', '.github/hooks/cachly-ambient-copilot.mjs', '.github/workflows/cachly.yml', '.mcp.json',
].sort();

describe('zieheServerNach', () => {
  it('traegt den Server in alles ein, was 0.14.6 geschrieben hat; der zweite Lauf aendert nichts', async () => {
    await projektAus0146();
    const r = await ziehe();
    expect(relativ(r.umgestellt)).toEqual(ALLE);
    expect([r.angepasst, r.offen]).toEqual([[], []]);
    expect(dateienMit(root, EIGEN)).toEqual(ALLE);
    // Das Buendel nennt api.cachly.dev als Vorgabe, sonst keine Datei mehr.
    expect(dateienMit(root, 'api.cachly.dev').filter((d) => !d.endsWith(HOOK_BUENDEL))).toEqual([]);
    expect(await ziehe()).toEqual({ umgestellt: [], angepasst: [], offen: [] });
  });

  it('der Git-Hook bleibt ausfuehrbar, und es bleibt keine Nebendatei liegen', async () => {
    await projektAus0146();
    const vorher = alleDateien(root);
    const modus = fs.statSync(path.join(root, '.git/hooks/post-commit')).mode;
    await ziehe();
    expect(fs.statSync(path.join(root, '.git/hooks/post-commit')).mode).toBe(modus);
    expect(alleDateien(root)).toEqual(vorher);
  });

  it('auch Hooks anderer Editoren (von `npx … setup`) und sehr alte Skripte mit Schluessel', async () => {
    for (const e of ['cursor', 'codex', 'gemini', 'agents', 'grok']) schreibe(`.${e}/hooks/cachly-ambient-${e}.mjs`, buildAmbientHook('Stop', 'ein-anderes-brain'));
    schreibe('.claude/hooks/cachly-ambient-stop.mjs', altesHookSkript('Stop', 'ein-anderes-brain', SCHLUESSEL));
    schreibe('.git/hooks/post-commit', alterGitHook('ein-anderes-brain', SCHLUESSEL));
    const r = await ziehe({ heimSchluessel: SCHLUESSEL });
    expect(r.umgestellt).toHaveLength(7);
  });

  it('laesst Hooks eines anderen Kontos in Ruhe: anderes Brain und anderer Schluessel', async () => {
    schreibe('.claude/hooks/cachly-ambient-stop.mjs', buildAmbientHook('Stop', 'ein-anderes-brain'));
    schreibe('.git/hooks/post-commit', alterGitHook('ein-anderes-brain', ANDERER_KEY));
    schreibe('.github/workflows/cachly.yml', 'steps:\n  - uses: cachly-dev/cachly-action@v1\n    with:\n      api-key: x\n      instance-id: ein-anderes-brain\n');
    // Im Heimordner liegt der Schluessel des anderen Kontos: Mit ihm senden die Hooks.
    expect(await ziehe({ heimSchluessel: ANDERER_KEY })).toEqual({ umgestellt: [], angepasst: [], offen: [] });
    // Die Skripte vom Juli 2026 endeten auf .sh. Steht darin der Schluessel des anderen Kontos, zaehlt der.
    schreibe('.claude/hooks/cachly-ambient-stop.sh', ['#!/bin/sh', '# cachly Ambient Recall — Stop v2', 'export CACHLY_BRAIN_INSTANCE_ID="ein-anderes-brain"',
      `export CACHLY_JWT="${ANDERER_KEY}"`, 'export CACHLY_HOOK_EVENT="Stop"', 'cat | npx @cachly-dev/mcp-server@latest ambient-recall 2>/dev/null || true', 'exit 0'].join('\n'));
    // Sendet der Hook mit unserem Schluessel, gehoert er uns, egal welches Brain er nennt.
    expect(relativ((await ziehe()).umgestellt)).toEqual(['.claude/hooks/cachly-ambient-stop.mjs']);
  });

  it('ohne Schluessel in der Erweiterung zaehlt nur das Brain (kein "leer gleich leer")', async () => {
    schreibe('.claude/hooks/cachly-ambient-stop.mjs', buildAmbientHook('Stop', 'ein-anderes-brain'));
    expect((await ziehe({ eigenerSchluessel: '', heimSchluessel: undefined })).umgestellt).toEqual([]);
    expect((await ziehe({ eigenerSchluessel: '', heimSchluessel: undefined, instanzen: () => ['', 'ein-anderes-brain'] })).umgestellt).toHaveLength(1);
  });

  it('findet den Git-Hook dort, wo Git ihn sucht: core.hooksPath, Husky, Arbeitsbaum', async () => {
    const hook = `#!/bin/sh\n${buildClsPostCommitHook(INSTANZ)}\n`;
    schreibe('.git/config', '[core]\n\thooksPath = tools/githooks\n');
    schreibe('tools/githooks/post-commit', hook);
    schreibe('.husky/post-commit', hook);
    expect(relativ((await ziehe()).umgestellt)).toEqual(['.husky/post-commit', 'tools/githooks/post-commit']);

    const baum = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-arbeitsbaum-'));
    try {
      schreibe('.git/worktrees/baum/commondir', '../..\n');
      fs.writeFileSync(path.join(baum, '.git'), `gitdir: ${path.join(root, '.git', 'worktrees', 'baum')}\n`);
      schreibe('.git/hooks/post-commit', hook);
      expect(relativ((await ziehe({ ordner: [baum] })).umgestellt)).toEqual(['.git/hooks/post-commit']);
    } finally {
      fs.rmSync(baum, { recursive: true, force: true });
    }
  });

  it('unbrauchbare Adresse: Hooks senden nichts mehr, ein anderer eigener Server bleibt, CI-Dateien auch', async () => {
    await projektAus0146();
    schreibe('.cursor/hooks/cachly-ambient-cursor.mjs', buildAmbientHook('Stop', INSTANZ, 'https://brain.kollege.example'));
    const r = await ziehe({ server: leseServerAdresse('brain.example.com') });
    expect(relativ(r.umgestellt)).toEqual(ALLE.filter((d) => !d.endsWith('.yml')));
    expect(lies('.claude/hooks/cachly-ambient-stop.mjs')).toContain(GESPERRTE_ADRESSE);
    expect(lies('.cursor/hooks/cachly-ambient-cursor.mjs')).toContain('https://brain.kollege.example');

    // Stimmt die Adresse wieder, kommt sie an die Stelle der Sperre. Gesendet hatte bis dahin nichts.
    const danach = await ziehe();
    expect(relativ(danach.angepasst)).toEqual([...ALLE.filter((d) => !d.endsWith('.yml')), '.cursor/hooks/cachly-ambient-cursor.mjs'].sort());
    expect(relativ(danach.umgestellt)).toEqual(['.github/workflows/cachly.yml']);
    expect(dateienMit(root, GESPERRTE_ADRESSE)).toEqual([]);
  });

  it('Server von cachly: nimmt nur die eigene Sperre heraus, nie den Server eines Kollegen', async () => {
    await projektAus0146();
    const vorher = lies('.claude/hooks/cachly-ambient-stop.mjs');
    await ziehe({ server: leseServerAdresse('kaputt') });
    schreibe('.cursor/hooks/cachly-ambient-cursor.mjs', buildAmbientHook('Stop', INSTANZ, 'https://brain.kollege.example'));
    await ziehe({ server: leseServerAdresse('') });
    expect(dateienMit(root, GESPERRTE_ADRESSE)).toEqual([]);
    expect(lies('.claude/hooks/cachly-ambient-stop.mjs')).toBe(vorher);
    expect(lies('.cursor/hooks/cachly-ambient-cursor.mjs')).toContain('https://brain.kollege.example');
  });

  it('MCP-Dateien ausserhalb des Projekts nur, wenn der Editor sie liest', async () => {
    const datei = path.join(root, 'heim', 'mcp.json');
    schreibe('heim/mcp.json', '{"mcpServers":{"cachly":{"command":"npx","args":[]}}}');
    expect((await ziehe()).umgestellt).toEqual([]);
    expect((await ziehe({ weitereMcpDateien: [datei] })).umgestellt).toEqual([datei]);
  });

  it('was sich nicht aendern laesst, steht in `offen`', async () => {
    schreibe('.mcp.json', '{ /* Kommentar */ "mcpServers": { "cachly": { "command": "npx", "args": [] } } }');
    expect(relativ((await ziehe()).offen)).toEqual(['.mcp.json']);
  });
});

describe('nachzugText', () => {
  const datei = (rel: string) => path.join(root, rel);

  it('nennt den Server, die Orte (Skripte eines Ordners einmal) und den naechsten Schritt', () => {
    const text = nachzugText(leseServerAdresse(EIGEN), {
      umgestellt: [datei('.claude/hooks/cachly-ambient-stop.mjs'), datei('.claude/hooks/cachly-ambient-pre-tool.mjs'), datei('.git/hooks/post-commit'), '/anderes/projekt/.mcp.json'],
      angepasst: [], offen: [datei('.vscode/mcp.json')],
    }, [root]);
    expect(text).toBe(
      'Some project files did not use your server https://brain.example.com. Your prompts and your API key could go to api.cachly.dev. '
      + 'Fixed in .claude/hooks, .git/hooks/post-commit, /anderes/projekt/.mcp.json. If these files are in Git, commit the change. '
      + 'cachly could not safely change .vscode/mcp.json. Please set CACHLY_API_URL to your server there. '
      + 'To be safe, create a new API key on your server.');
  });

  it('unbrauchbare Adresse: sagt, was bis jetzt an api.cachly.dev ging, und nennt keine Adresse', () => {
    const e = { umgestellt: [datei('.claude/hooks/cachly-ambient-stop.mjs')], angepasst: [], offen: [] };
    expect(nachzugText(leseServerAdresse('htps://brain.example.com'), e, [root])).toBe(
      'Some project files did not use the server from "cachly.apiUrl". Your prompts and your API key could go to api.cachly.dev. '
      + 'Stopped in .claude/hooks until the address is right. To be safe, create a new API key on your server.');
    expect(nachzugText(leseServerAdresse(''), { umgestellt: [], angepasst: [], offen: [datei('.mcp.json')] }, [root])).toBe('');
  });

  it('schweigt, wenn nichts an api.cachly.dev ging, und bleibt bei vielen Projekten lesbar', () => {
    expect(nachzugText(leseServerAdresse(EIGEN), { umgestellt: [], angepasst: [datei('.mcp.json')], offen: [] }, [root])).toBe('');
    const viele = Array.from({ length: 9 }, (_, i) => `/p${i}/.mcp.json`);
    expect(nachzugText(leseServerAdresse(EIGEN), { umgestellt: viele, angepasst: [], offen: [] }, [root])).toContain('/p5/.mcp.json and 3 more. If');
  });
});
