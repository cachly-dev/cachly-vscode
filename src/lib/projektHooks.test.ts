import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';
import { frischeBuendelAuf, installiereAmbientHooks, installiereClsHook } from './projektHooks';
import { AMBIENT_HOOK_VERSION, AMBIENT_SCRIPT_NAMES, HOOK_BUENDEL } from './ambient';
import { CLS_HOOK_VERSION } from './config';
import { alleDateien, alterGitHook, dateienMit, FREMDER_GIT_HOOK, INSTANZ, SCHLUESSEL } from './__fixtures__/altprojekt';

const BUENDEL = fileURLToPath(new URL(`../../hooks/${HOOK_BUENDEL}`, import.meta.url));

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-hooks-'));
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
});
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

const lies = (...teile: string[]) => fs.readFileSync(path.join(root, ...teile), 'utf8');

describe('installiereAmbientHooks (v5)', () => {
  it('schreibt vier Skripte, das Buendel daneben und die Eintraege in settings.json — ohne Schluessel', async () => {
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    const dir = path.join(root, '.claude', 'hooks');
    expect(fs.readdirSync(dir).sort()).toEqual([...Object.values(AMBIENT_SCRIPT_NAMES), HOOK_BUENDEL].sort());
    for (const name of Object.values(AMBIENT_SCRIPT_NAMES)) {
      const s = lies('.claude', 'hooks', name);
      expect(s).toContain(`${AMBIENT_HOOK_VERSION}`);
      expect(s).toContain(`process.env.CACHLY_BRAIN_INSTANCE_ID = '${INSTANZ}';`);
      expect(s).toContain(`await import('./${HOOK_BUENDEL}');`);
    }
    // das Buendel ist dieselbe Datei, die ins VSIX kommt
    expect(fs.readFileSync(path.join(dir, HOOK_BUENDEL)).equals(fs.readFileSync(BUENDEL))).toBe(true);
    const settings = JSON.parse(lies('.claude', 'settings.json'));
    expect(Object.keys(settings.hooks).sort()).toEqual(['PreToolUse', 'SessionStart', 'Stop', 'UserPromptSubmit']);
    expect(dateienMit(root, 'CACHLY_JWT =')).toEqual([]);
    expect(dateienMit(root, 'cky_')).toEqual([]);
  });

  it('ist idempotent: der zweite Lauf aendert nichts', async () => {
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    const stand = (): Record<string, number> =>
      Object.fromEntries(alleDateien(root).map((f) => [f, fs.statSync(path.join(root, f)).mtimeMs]));
    const vorher = stand();
    await new Promise((r) => setTimeout(r, 20));
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    expect(stand()).toEqual(vorher);
  });

  it('laesst fremde Hooks und fremde Einstellungen stehen', async () => {
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(
      path.join(root, '.claude', 'settings.json'),
      JSON.stringify({ model: 'opus', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: '/x/mein.sh' }] }] } }),
    );
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    const s = JSON.parse(lies('.claude', 'settings.json'));
    expect(s.model).toBe('opus');
    expect(s.hooks.SessionStart).toHaveLength(2);
    expect(s.hooks.SessionStart[0].hooks[0].command).toBe('/x/mein.sh');
  });

  it('schreibt NICHTS, wenn das Buendel fehlt (ohne Buendel taten die Skripte nichts)', async () => {
    await installiereAmbientHooks(root, INSTANZ, path.join(root, 'gibt-es-nicht.mjs'));
    expect(fs.existsSync(path.join(root, '.claude'))).toBe(false);
  });

  it('fasst eine settings.json, die sich nicht lesen laesst, nicht an', async () => {
    fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), '{ kaputt');
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    expect(lies('.claude', 'settings.json')).toBe('{ kaputt');
  });
});

describe('installiereClsHook (v3)', () => {
  it('schreibt keinen Hook, wenn die Instanz-ID Shell-Zeichen enthaelt, und laesst einen fremden Hook unberuehrt', async () => {
    // 05.11.2026: cachly.instanceId aus .vscode/settings.json eines fremden Repos landete
    // ungeprueft im Shell-Skript, das bei jedem Commit laeuft.
    const boese = 'x"; touch GEHACKT; echo "';
    const meldungen: string[] = [];
    await installiereClsHook(root, boese, (...t: unknown[]) => { meldungen.push(t.map(String).join(' ')); });
    expect(fs.existsSync(path.join(root, '.git', 'hooks', 'post-commit'))).toBe(false);
    expect(meldungen.join('\n')).toMatch(/skipped/);

    fs.writeFileSync(path.join(root, '.git', 'hooks', 'post-commit'), FREMDER_GIT_HOOK);
    await installiereClsHook(root, boese, () => {});
    expect(lies('.git', 'hooks', 'post-commit')).toBe(FREMDER_GIT_HOOK);
  });

  it('legt den Hook ohne Schluessel an', async () => {
    await installiereClsHook(root, INSTANZ);
    const h = lies('.git', 'hooks', 'post-commit');
    expect(h).toContain(`Continuous Learning Stream ${CLS_HOOK_VERSION}`);
    expect(h).toContain(`export CACHLY_BRAIN_INSTANCE_ID="${INSTANZ}"`);
    expect(h).not.toContain('CACHLY_JWT');
  });

  it('ersetzt einen alten Block MIT Schluessel an Ort und Stelle und laesst den fremden Hook davor stehen', async () => {
    fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(root, '.git', 'hooks', 'post-commit'), FREMDER_GIT_HOOK + '\n' + alterGitHook(INSTANZ, SCHLUESSEL));
    await installiereClsHook(root, INSTANZ);
    const h = lies('.git', 'hooks', 'post-commit');
    expect(h).toContain('mein eigener post-commit');
    expect(h).not.toContain(SCHLUESSEL);
    expect(h).toContain(`Continuous Learning Stream ${CLS_HOOK_VERSION}`);
    expect(h.match(/# cachly CLS/g)).toHaveLength(1);
  });

  it('haengt an einen fremden Hook an, statt ihn zu ersetzen', async () => {
    fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(root, '.git', 'hooks', 'post-commit'), FREMDER_GIT_HOOK);
    await installiereClsHook(root, INSTANZ);
    const h = lies('.git', 'hooks', 'post-commit');
    expect(h.startsWith(FREMDER_GIT_HOOK.trimEnd())).toBe(true);
    expect(h).toContain('# cachly CLS');
  });

  // Bis 0.14.6 nannte der Git-Hook keine Adresse: Jeder Commit ging samt Schluessel an api.cachly.dev.
  describe('eigener Server', () => {
    const EIGEN = 'https://brain.example.com';
    const hook = () => lies('.git', 'hooks', 'post-commit');
    const ZEILE = `[ -n "\${CACHLY_API_URL:-}" ] || export CACHLY_API_URL='${EIGEN}'`;

    it('steht im neuen Hook gleich hinter dem Brain; beim Server von cachly steht keine Adresse', async () => {
      await installiereClsHook(root, INSTANZ, undefined, `${EIGEN}/`);
      expect(hook()).toContain(`export CACHLY_BRAIN_INSTANCE_ID="${INSTANZ}"\n${ZEILE}\nCLS_SHA=`);
      await installiereClsHook(root, INSTANZ, undefined, 'https://api.cachly.dev');
      expect(hook()).not.toContain('CACHLY_API_URL');
    });

    it('kommt auch in einen Hook, der schon aktuell ist, und bleibt beim Neuschreiben ohne Angabe', async () => {
      await installiereClsHook(root, INSTANZ);
      await installiereClsHook(root, INSTANZ, undefined, EIGEN);
      expect(hook()).toContain(ZEILE);
      await installiereClsHook(root, INSTANZ);
      expect(hook()).toContain(ZEILE);
      expect(hook().match(/CACHLY_API_URL=/g)).toHaveLength(1);
    });

    it('ein aktueller Hook bekommt das Brain dieses Projekts, sonst landen die Commits im alten', async () => {
      fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
      await installiereClsHook(root, 'altes-brain');
      fs.writeFileSync(path.join(root, '.git', 'hooks', 'post-commit'), `${FREMDER_GIT_HOOK}\n${hook()}`);
      await installiereClsHook(root, INSTANZ, undefined, EIGEN);
      expect(hook().startsWith(FREMDER_GIT_HOOK)).toBe(true);
      expect(hook()).toContain(`export CACHLY_BRAIN_INSTANCE_ID="${INSTANZ}"\n${ZEILE}\n`);
      expect(hook()).not.toContain('altes-brain');
    });

    it('ein alter Block mit Schluessel wird ersetzt und nennt danach den Server', async () => {
      fs.mkdirSync(path.join(root, '.git', 'hooks'), { recursive: true });
      fs.writeFileSync(path.join(root, '.git', 'hooks', 'post-commit'), alterGitHook(INSTANZ, SCHLUESSEL));
      await installiereClsHook(root, INSTANZ, undefined, EIGEN);
      expect(hook()).toContain(ZEILE);
      expect(hook()).not.toContain(SCHLUESSEL);
    });
  });

  it('tut nichts ohne .git', async () => {
    const ohneGit = fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-ohnegit-'));
    try {
      await installiereClsHook(ohneGit, INSTANZ);
      expect(fs.readdirSync(ohneGit)).toEqual([]);
    } finally {
      fs.rmSync(ohneGit, { recursive: true, force: true });
    }
  });
});

// Ein Update der Erweiterung brachte das neue Buendel bis 0.12.18 nicht in
// bestehende Projekte (12.11.2026: Filter fuer private Lektionen, MCP 0.10.250).
describe('frischeBuendelAuf', () => {
  const buendelImProjekt = () => path.join(root, '.claude', 'hooks', HOOK_BUENDEL);

  it('ersetzt ein altes Buendel, laesst die Skripte stehen und keine Zwischendatei zurueck', async () => {
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    fs.writeFileSync(buendelImProjekt(), '// altes Buendel\n');
    const skript = lies('.claude', 'hooks', AMBIENT_SCRIPT_NAMES.UserPromptSubmit);

    const geschrieben = await frischeBuendelAuf([root, root], BUENDEL);

    expect(geschrieben).toEqual([buendelImProjekt()]);
    expect(fs.readFileSync(buendelImProjekt()).equals(fs.readFileSync(BUENDEL))).toBe(true);
    expect(lies('.claude', 'hooks', AMBIENT_SCRIPT_NAMES.UserPromptSubmit)).toBe(skript);
    expect(fs.readdirSync(path.join(root, '.claude', 'hooks')).filter((f) => f.endsWith('.neu'))).toEqual([]);
  });

  it('legt nichts an, wo noch kein Buendel liegt', async () => {
    expect(await frischeBuendelAuf([root], BUENDEL)).toEqual([]);
    expect(fs.existsSync(path.join(root, '.claude'))).toBe(false);
  });

  it('schreibt nicht, wenn das Buendel schon aktuell ist', async () => {
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    const vorher = fs.statSync(buendelImProjekt()).mtimeMs;
    expect(await frischeBuendelAuf([root], BUENDEL)).toEqual([]);
    expect(fs.statSync(buendelImProjekt()).mtimeMs).toBe(vorher);
  });

  it('laesst das Projekt unberuehrt, wenn das mitgelieferte Buendel fehlt', async () => {
    await installiereAmbientHooks(root, INSTANZ, BUENDEL);
    fs.writeFileSync(buendelImProjekt(), '// altes Buendel\n');
    expect(await frischeBuendelAuf([root], path.join(root, 'gibt-es-nicht.mjs'))).toEqual([]);
    expect(fs.readFileSync(buendelImProjekt(), 'utf8')).toBe('// altes Buendel\n');
  });
});
