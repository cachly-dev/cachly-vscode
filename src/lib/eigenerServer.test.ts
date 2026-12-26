// Welche Adresse in Hooks, CI- und MCP-Dateien kommt. Nur Text; ob danach wirklich nichts mehr
// an api.cachly.dev geht, zeigt eigenerServer.e2e.test.ts mit echten Prozessen.

import { describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import { fileURLToPath } from 'url';
import { apiZeile, buildAmbientHook } from './ambient';
import { buildClsPostCommitHook } from './config';
import { adresseImHook, neueAdresse, setzeInCi, setzeInHook, setzeInMcpDatei, setzeInstanzImGitHook } from './eigenerServer';
import { GESPERRTE_ADRESSE, leseServerAdresse } from './serverAdresse';

const EIGEN = 'https://brain.example.com';
const ANDERER = 'https://brain.kollege.example';
const CACHLY = 'https://api.cachly.dev';
const INSTANZ = '8e03addd-a2d9-406e-bcbb-d6d8c938a3d0';
const eigen = leseServerAdresse(EIGEN);
const standard = leseServerAdresse('');
const unbrauchbar = leseServerAdresse('htps://brain.example.com');

describe('neueAdresse: was danach in der Datei steht', () => {
  it.each([
    // [steht da, eingestellt, danach]
    [undefined, eigen, EIGEN],
    [CACHLY, eigen, EIGEN],
    [ANDERER, eigen, EIGEN],
    [GESPERRTE_ADRESSE, eigen, EIGEN],
    [`${EIGEN}/`, eigen, `${EIGEN}/`], // dieselbe Adresse, anders geschrieben: nicht anfassen
    [undefined, unbrauchbar, GESPERRTE_ADRESSE],
    [CACHLY, unbrauchbar, GESPERRTE_ADRESSE],
    [ANDERER, unbrauchbar, ANDERER], // geht nicht an cachly
    [undefined, standard, undefined],
    [ANDERER, standard, ANDERER], // den Server eines Kollegen nehmen wir nie heraus
    [GESPERRTE_ADRESSE, standard, undefined],
  ])('steht %j da und ist %j eingestellt: %j', (alt, server, neu) => {
    expect(neueAdresse(alt, server)).toBe(neu);
  });
});

describe('apiZeile: die Zeile im Hook-Skript', () => {
  it('keine Zeile nur beim Server von cachly', () => {
    for (const a of [undefined, '', '  ', CACHLY, `${CACHLY}/`, 'HTTPS://API.cachly.dev:443', 'http://api.cachly.dev']) expect(apiZeile(a)).toEqual([]);
  });

  // Bis 0.14.6 kam hier keine Zeile, und der Hook nahm api.cachly.dev.
  it('aus einer unbrauchbaren Adresse wird die gesperrte, nie "keine Zeile"', () => {
    for (const a of ['htps://brain.example.com', 'brain.example.com', 'cky_live_versehentlich', GESPERRTE_ADRESSE]) {
      expect(apiZeile(a), a).toEqual([`process.env.CACHLY_API_URL ||= '${GESPERRTE_ADRESSE}';`]);
    }
  });

  it('ohne Anmeldedaten und Anfrage: Hook-Skripte werden eingecheckt', () => {
    expect(apiZeile('https://name:geheim@brain.example.com/x?token=abc')).toEqual(["process.env.CACHLY_API_URL ||= 'https://brain.example.com/x';"]);
  });

  // EigenerServerTest.kt (JetBrains) schneidet jsString und apiZeile aus ambient.ts und fuehrt sie allein aus.
  it('laeuft auch allein, ohne den Rest der Datei', () => {
    const quelle = fs.readFileSync(fileURLToPath(new URL('./ambient.ts', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
    const funktion = (name: string) => new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`).exec(quelle)![0];
    const adressen = [EIGEN, 'https://Brain.Example.com:443/cachly//', "https://brain.example.com/it's", 'http://[::1]:8080', CACHLY, ''];
    const js = (funktion('jsString') + funktion('apiZeile')).replace(/: string(?:\[]| \| undefined)?(?=[){ ])/g, '')
      + `console.log(JSON.stringify(${JSON.stringify(adressen)}.map((a) => apiZeile(a))));`;
    const lauf = spawnSync(process.execPath, ['--input-type=commonjs', '-'], { input: js, encoding: 'utf8' });
    expect(JSON.parse(lauf.stdout), lauf.stderr).toEqual(adressen.map((a) => apiZeile(a)));
  });
});

describe('setzeInHook', () => {
  const skript = buildAmbientHook('Stop', INSTANZ);
  const git = `#!/bin/sh\necho "mein eigener Hook"\n\n${buildClsPostCommitHook(INSTANZ)}\n`;

  it.each([['Hook-Skript', skript], ['Git-Hook', git]])('%s: hinein, austauschen, heraus; der Rest bleibt Zeichen fuer Zeichen', (_name, ohne) => {
    const mit = setzeInHook(ohne, () => EIGEN);
    expect(mit).not.toBe(ohne);
    expect(adresseImHook(mit)).toBe(EIGEN);
    expect(mit.split('\n').filter((z) => !z.includes('CACHLY_API_URL'))).toEqual(ohne.split('\n'));
    expect(setzeInHook(mit, () => EIGEN)).toBe(mit);
    expect(adresseImHook(setzeInHook(mit, () => ANDERER))).toBe(ANDERER);
    expect(setzeInHook(mit, () => undefined)).toBe(ohne);
  });

  it('ein nachgetragenes Skript ist genau das, das eine Einrichtung mit eigenem Server schreibt', () => {
    expect(setzeInHook(skript, () => EIGEN)).toBe(buildAmbientHook('Stop', INSTANZ, EIGEN));
  });

  it('fragt je Block mit dem Brain, das dort steht, und laesst andere in Ruhe', () => {
    const zwei = `${skript}\n${buildAmbientHook('Stop', 'fremdes-brain')}\n`;
    const gefragt: string[] = [];
    const neu = setzeInHook(zwei, (alt, instanz) => { gefragt.push(instanz); return instanz === INSTANZ ? EIGEN : alt; });
    expect(gefragt).toEqual([INSTANZ, 'fremdes-brain']);
    expect(neu.match(/CACHLY_API_URL/g)).toHaveLength(1);
  });

  it('behaelt Windows-Zeilenenden', () => {
    const crlf = skript.replace(/\n/g, '\r\n');
    expect(setzeInHook(crlf, () => EIGEN)).toBe(buildAmbientHook('Stop', INSTANZ, EIGEN).replace(/\n/g, '\r\n'));
  });

  it('kennt auch den Git-Hook, den JetBrains schreibt', () => {
    const jetbrains = `# cachly CLS\nCLS_ID="${INSTANZ}"\nCLS_SHA=x\nexit 0\n`;
    expect(adresseImHook(setzeInHook(jetbrains, () => EIGEN))).toBe(EIGEN);
    expect(setzeInstanzImGitHook(jetbrains, 'neu')).toContain('CLS_ID="neu"');
  });

  it('ein Text ohne cachly-Block bleibt, wie er ist', () => {
    const fremd = '#!/bin/sh\nexport CACHLY_API_URL=https://x\necho hallo\n';
    expect(setzeInHook(fremd, () => EIGEN)).toBe(fremd);
  });

  it.skipIf(process.platform === 'win32')('die Shell nimmt die Adresse woertlich; eine gesetzte Umgebung gewinnt', () => {
    const boese = "https://brain.example.com/it's$(touch gehackt)`touch gehackt`";
    const zeilen = setzeInHook('export CACHLY_BRAIN_INSTANCE_ID="x"\n', () => boese);
    const lauf = (umgebung: Record<string, string>) =>
      spawnSync('sh', ['-c', `set -eu\n${zeilen}printf %s "$CACHLY_API_URL"`], { env: { PATH: process.env.PATH, ...umgebung } as NodeJS.ProcessEnv, encoding: 'utf8' }).stdout;
    expect(lauf({})).toBe(boese);
    expect(lauf({ CACHLY_API_URL: ANDERER })).toBe(ANDERER);
    expect(fs.existsSync('gehackt')).toBe(false);
  });
});

describe('setzeInCi', () => {
  const unseres = (i: string) => i === INSTANZ;
  const github = (extra = '') => `jobs:
  learn:
    steps:
      - uses: actions/checkout@v4
      - name: Fremd
        uses: other/action@v1
        with:
          api-key: \${{ secrets.OTHER }}
      - uses: cachly-dev/cachly-action@v1
        with:
          mode: learn
          api-key: \${{ secrets.CACHLY_API_KEY }}
${extra}          instance-id: ${INSTANZ}
`;

  it('GitHub: `api-url` nur im Schritt von cachly, hinter `api-key`, gleich eingerueckt', () => {
    expect(setzeInCi(github(), EIGEN, unseres)).toBe(github(`          api-url: '${EIGEN}'\n`));
  });

  it('GitHub: eine Adresse, die schon dasteht, bleibt; der zweite Lauf aendert nichts', () => {
    const eigene = github(`          api-url: ${ANDERER}\n`);
    expect(setzeInCi(eigene, EIGEN, unseres)).toBe(eigene);
    const einmal = setzeInCi(github(), EIGEN, unseres);
    expect(setzeInCi(einmal, EIGEN, unseres)).toBe(einmal);
  });

  it('GitHub: ein anderes Brain bleibt, wie es ist', () => {
    expect(setzeInCi(github(), EIGEN, () => false)).toBe(github());
  });

  it('GitHub: `with:` vor `uses:`, Kommentare und Windows-Zeilenenden', () => {
    const text = `    steps:
      - name: cachly
        with:
          api-key: x
          instance-id: "${INSTANZ}"
  # ein Kommentar links
        uses: "cachly-dev/cachly-action@v1"
      - name: danach
        with:
          api-key: y
`.replace(/\n/g, '\r\n');
    const neu = setzeInCi(text, EIGEN, unseres);
    expect(neu).toContain(`          api-key: x\r\n          api-url: '${EIGEN}'\r\n`);
    expect(neu.match(/api-url/g)).toHaveLength(1);
  });

  it('GitLab: CACHLY_API_URL unter `variables`, falls sie dort noch nicht steht', () => {
    const gitlab = `variables:\n  CACHLY_INSTANCE_ID: "${INSTANZ}"\n`;
    expect(setzeInCi(gitlab, EIGEN, unseres)).toBe(`${gitlab}  CACHLY_API_URL: '${EIGEN}'\n`);
    const mit = `${gitlab}  CACHLY_API_URL: "${ANDERER}"\n`;
    expect(setzeInCi(mit, EIGEN, unseres)).toBe(mit);
    expect(setzeInCi(gitlab, EIGEN, () => false)).toBe(gitlab);
  });
});

describe('setzeInMcpDatei', () => {
  const datei = (env: Record<string, unknown>, gruppe = 'mcpServers') =>
    `${JSON.stringify({ [gruppe]: { fremd: { command: 'node', env: { T: '1' } }, cachly: { command: 'npx', args: ['-y', 'p'], env } } }, null, 2)}\n`;
  const alle = () => true;
  const env = (r: ReturnType<typeof setzeInMcpDatei>, gruppe = 'mcpServers') =>
    r.art === 'geaendert' ? JSON.parse(r.text)[gruppe].cachly.env : r.art;

  it('trennt api.cachly.dev und eine fehlende Adresse vom eigenen Server', () => {
    for (const alt of [{ CACHLY_API_URL: CACHLY }, {}]) {
      const r = setzeInMcpDatei(datei({ ...alt, CACHLY_BRAIN_INSTANCE_ID: INSTANZ }), eigen, alle);
      expect(r).toMatchObject({ art: 'geaendert', gingAnCachly: true });
      expect(env(r)).toEqual({ CACHLY_API_URL: EIGEN, CACHLY_BRAIN_INSTANCE_ID: INSTANZ });
    }
    expect(env(setzeInMcpDatei(datei({}, 'servers'), eigen, alle), 'servers')).toEqual({ CACHLY_API_URL: EIGEN });
  });

  it('aendert nur den Wert: Einrueckung, Kommentare und andere Server bleiben', () => {
    const text = `{\n\t// mein Server\n\t"mcpServers": { "cachly": { "command": "npx", "env": { "CACHLY_API_URL": "${CACHLY}" } }, "x": { "command": "y" }, },\n}\n`;
    expect(setzeInMcpDatei(text, eigen, alle)).toEqual({ art: 'geaendert', text: text.replace(CACHLY, EIGEN), gingAnCachly: true });
    const tabs = `${JSON.stringify({ mcpServers: { cachly: { command: 'npx' } } }, null, '\t')}\n`;
    expect(setzeInMcpDatei(tabs, eigen, alle)).toMatchObject({
      text: `${JSON.stringify({ mcpServers: { cachly: { command: 'npx', env: { CACHLY_API_URL: EIGEN } } } }, null, '\t')}\n`,
    });
  });

  it('fehlt die Adresse in einer Datei mit Kommentaren, sagt es das, statt sie umzuschreiben', () => {
    expect(setzeInMcpDatei('{ /* x */ "mcpServers": { "cachly": { "command": "npx" } } }', eigen, alle)).toEqual({ art: 'offen' });
  });

  it('laesst in Ruhe: andere Konten, Verweise auf die Umgebung, selbst eingetragene Adressen mit `url`, kaputte Dateien', () => {
    const egal = [
      setzeInMcpDatei(datei({ CACHLY_API_URL: CACHLY }), eigen, () => false),
      setzeInMcpDatei(datei({ CACHLY_API_URL: '${env:CACHLY_API_URL}' }), eigen, alle),
      setzeInMcpDatei('{"mcpServers":{"cachly":{"url":"https://mcp.cachly.dev/mcp"}}}', eigen, alle),
      setzeInMcpDatei('{ kaputt', eigen, alle),
      setzeInMcpDatei('[]', eigen, alle),
      setzeInMcpDatei(datei({ CACHLY_API_URL: `${EIGEN}/` }), eigen, alle),
      setzeInMcpDatei(datei({}), standard, alle),
      setzeInMcpDatei(datei({ CACHLY_API_URL: ANDERER }), standard, alle),
    ];
    expect(egal).toEqual(egal.map(() => ({ art: 'nichts' })));
  });

  it('reicht Brain und Schluessel aus der Datei weiter, einen Verweis nicht', () => {
    const gefragt: unknown[] = [];
    const merke = (instanz?: string, schluessel?: string) => { gefragt.push([instanz, schluessel]); return false; };
    setzeInMcpDatei(datei({ CACHLY_BRAIN_INSTANCE_ID: 'a', CACHLY_JWT: 'cky_live_x' }), eigen, merke);
    setzeInMcpDatei(datei({ CACHLY_JWT: '${env:CACHLY_JWT}' }), eigen, merke);
    expect(gefragt).toEqual([['a', 'cky_live_x'], [undefined, undefined]]);
  });

  it('sperrt bei einer unbrauchbaren Adresse und nimmt die Sperre wieder heraus', () => {
    const zu = setzeInMcpDatei(datei({ CACHLY_API_URL: CACHLY }), unbrauchbar, alle);
    expect(env(zu)).toEqual({ CACHLY_API_URL: GESPERRTE_ADRESSE });
    const auf = setzeInMcpDatei((zu as { text: string }).text, standard, alle);
    expect(auf).toMatchObject({ gingAnCachly: false });
    expect(env(auf)).toEqual({ CACHLY_API_URL: CACHLY });
  });
});
