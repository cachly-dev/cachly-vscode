import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fensterBereich, fremdesProjekt, stempelFuer, trenne, zaehlung, type Fenster, type ProjektLektion } from './projektBereich';
import { ermittleProjektIdentitaet } from './projektId';

const ordner: string[] = [];
const tmp = () => { const p = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-bereich-'))); ordner.push(p); return p; };
afterEach(() => { for (const p of ordner.splice(0)) fs.rmSync(p, { recursive: true, force: true }); });

/** Ein Projekt mit Git-Ordner und Remote; die Datei darin gibt es wirklich. */
function repo(name: string, eltern = tmp()): { wurzel: string; datei: string } {
  const wurzel = path.join(eltern, name);
  fs.mkdirSync(path.join(wurzel, '.git'), { recursive: true });
  fs.writeFileSync(path.join(wurzel, '.git', 'config'), `[remote "origin"]\n\turl = git@github.com:acme/${name}.git\n`);
  fs.mkdirSync(path.join(wurzel, 'src'));
  const datei = path.join(wurzel, 'src', 'index.ts');
  fs.writeFileSync(datei, '');
  return { wurzel, datei };
}

/** Ein Heimordner, dessen Register diese Projekte kennt. */
function heimMit(projekte: Record<string, string>): string {
  const heim = tmp();
  fs.mkdirSync(path.join(heim, '.cachly'));
  fs.writeFileSync(path.join(heim, '.cachly', 'projekte.json'), JSON.stringify({ projekte }));
  return heim;
}

const FAMBANDE = { id: 'p_00000000000000fa', name: 'fambande' };
const OHNE_ENV = { env: {} };
/** Aus einem Projekt gesehen: was bleibt, und was wird gezaehlt? */
function sicht(lektionen: ProjektLektion[], f: Fenster, heim: string, frage = '') {
  const { hier, woanders } = trenne(lektionen, fensterBereich(f, { heim, lektionen, ...OHNE_ENV }), frage);
  return { hier: hier.map((l) => l.topic), weg: zaehlung(woanders) };
}

describe('Lektionen anderer Projekte', () => {
  it('fallen nur mit Beleg heraus und werden gezaehlt: Stempel, Thema, Tag, Pfad', () => {
    const { wurzel, datei } = repo('cachly');
    const heim = heimMit({ [FAMBANDE.id]: FAMBANDE.name });
    const eigene = { id: ermittleProjektIdentitaet(wurzel)!.id, name: 'cachly' };
    expect(sicht([
      { topic: 'ci:cache', projekt: eigene },
      { topic: 'ci:runner', projekt: FAMBANDE },
      { topic: 'ci:beide', projekt: { id: 'mehrere' } },
      { topic: 'fambande:deploy' },
      { topic: 'rule:fambande-tests-first' },
      { topic: 'db:migration', tags: ['project:fambande'] },
      { topic: 'db:index', file_paths: ['/home/anna/fambande/api/db.go'] },
      { topic: 'db:beide', file_paths: ['/home/anna/fambande/api/db.go', '/home/anna/cachly/api/db.go'] },
      { topic: 'docker:layer-cache' },
    ], { datei, ordner: [wurzel] }, heim)).toEqual({
      hier: ['ci:cache', 'ci:beide', 'db:beide', 'docker:layer-cache'], weg: 'fambande 5',
    });
  });

  it('Antwort ohne Feld `projekt` und ohne bekanntes Projekt: Alles bleibt, wie es war', () => {
    const { wurzel, datei } = repo('cachly');
    const alt = [{ topic: 'fambande:deploy' }, { topic: 'docker:layer-cache', tags: 'ops' }, { topic: 'x', tags: [null, 1], file_paths: null }];
    expect(sicht(alt, { datei, ordner: [wurzel] }, tmp())).toEqual({ hier: ['fambande:deploy', 'docker:layer-cache', 'x'], weg: '' });
  });

  it('Das Projekt kennt auch die API (bound_projects); kaputte Eintraege stoeren nicht', () => {
    const { wurzel } = repo('cachly');
    const k = fensterBereich({ ordner: [wurzel] }, { heim: tmp(), gebunden: [null, {}, { project_id: FAMBANDE.id, project_name: 'fambande' }], ...OHNE_ENV })!;
    expect(fremdesProjekt({ topic: 'fambande:deploy' }, k)).toBe('fambande');
  });

  it('Ohne Git wird nicht getrennt, auch nicht mit Stempeln', () => {
    const blank = tmp();
    expect(fensterBereich({ ordner: [blank] }, { heim: tmp(), ...OHNE_ENV })).toBeNull();
    expect(fensterBereich({ ordner: [] }, { heim: tmp(), ...OHNE_ENV })).toBeNull();
    expect(sicht([{ topic: 'a', projekt: FAMBANDE }], { ordner: [blank] }, tmp())).toEqual({ hier: ['a'], weg: '' });
  });

  it('Nennt die Frage das andere Projekt, will der Mensch dorthin sehen', () => {
    const { wurzel } = repo('cachly');
    const l = [{ topic: 'ci:runner', projekt: FAMBANDE }];
    expect(sicht(l, { ordner: [wurzel] }, tmp(), 'how did fambande deploy').hier).toEqual(['ci:runner']);
    expect(sicht(l, { ordner: [wurzel] }, tmp(), 'how to deploy').hier).toEqual([]);
  });

  it('Was im selben Fenster offen ist, gehoert dazu; die Datei gibt die Sicht vor', () => {
    const eltern = tmp();
    const [cachly, shop, fremd] = [repo('cachly', eltern), repo('shop', eltern), repo('fambande', eltern)];
    const l = [cachly, shop, fremd].map(({ wurzel }, i) => {
      const { id, name } = ermittleProjektIdentitaet(wurzel)!;
      return { topic: `t:${i}`, projekt: { id, name } };
    });
    const heim = tmp();
    expect(sicht(l, { datei: cachly.datei, ordner: [cachly.wurzel, shop.wurzel] }, heim)).toEqual({ hier: ['t:0', 't:1'], weg: 'fambande 1' });
    // Eine Datei aus einem Projekt, das nicht im Fenster liegt: Dann zaehlt auch dieses.
    expect(sicht(l, { datei: fremd.datei, ordner: [cachly.wurzel] }, heim)).toEqual({ hier: ['t:0', 't:2'], weg: 'shop 1' });
    // Eine Datei ausserhalb von Git aendert nichts an der Sicht des Fensters.
    expect(sicht(l, { datei: path.join(heim, 'notiz.md'), ordner: [cachly.wurzel] }, heim).hier).toEqual(['t:0']);
  });

  it('CACHLY_PROJEKT_TRENNUNG=0 schaltet ab, CACHLY_PROJEKT_AUCH nimmt ein Projekt dazu', () => {
    const { wurzel } = repo('cachly');
    const l = [{ topic: 'ci:runner', projekt: FAMBANDE }];
    expect(fensterBereich({ ordner: [wurzel] }, { heim: tmp(), env: { CACHLY_PROJEKT_TRENNUNG: '0' } })).toBeNull();
    expect(trenne(l, fensterBereich({ ordner: [wurzel] }, { heim: tmp(), env: { CACHLY_PROJEKT_AUCH: 'fambande' } })).hier).toEqual(l);
  });
});

describe('Stempel fuer eine neue Lektion', () => {
  const q = (heim = tmp()) => ({ heim, ...OHNE_ENV });

  it('Kennung und Name wie im MCP-Server: aus dem Remote, gleich fuer jeden Klon', () => {
    const { wurzel, datei } = repo('cachly');
    const zweiter = repo('cachly');
    const { projekt } = stempelFuer({ datei, ordner: [wurzel] }, { topic: 'a:b' }, q());
    expect(projekt).toEqual({ id: expect.stringMatching(/^p_[0-9a-f]{16}$/) as string, name: 'cachly' });
    expect(stempelFuer({ ordner: [zweiter.wurzel] }, { topic: 'a:b' }, q())).toEqual({ projekt });
  });

  it('keiner ohne Git-Projekt: Der Ordnername bleibt auf dem Rechner', () => {
    expect(stempelFuer({ ordner: [tmp()] }, { topic: 'a:b' }, q())).toEqual({});
    expect(stempelFuer({ ordner: [] }, { topic: 'a:b' }, q())).toEqual({});
  });

  it('keiner, wenn Thema, Tag oder Pfad ein anderes bekanntes Projekt nennen', () => {
    const { wurzel } = repo('cachly');
    const heim = heimMit({ [FAMBANDE.id]: FAMBANDE.name });
    for (const l of [{ topic: 'fambande:deploy' }, { topic: 'a:b', tags: ['project:fambande'] }, { topic: 'a:b', file_paths: ['/w/fambande/x.ts'] }]) {
      expect(stempelFuer({ ordner: [wurzel] }, l, q(heim))).toEqual({});
    }
    expect(stempelFuer({ ordner: [wurzel] }, { topic: 'docker:deploy' }, q(heim))).toHaveProperty('projekt.name', 'cachly');
  });

  it('Zwei Projekte im Fenster: Nur die Datei sagt, welches gemeint ist, und das Thema darf ihr nicht widersprechen', () => {
    const eltern = tmp();
    const [cachly, shop] = [repo('cachly', eltern), repo('shop', eltern)];
    const beide = [cachly.wurzel, shop.wurzel];
    expect(stempelFuer({ ordner: beide }, { topic: 'a:b' }, q())).toEqual({});
    expect(stempelFuer({ datei: shop.datei, ordner: beide }, { topic: 'a:b' }, q())).toHaveProperty('projekt.name', 'shop');
    expect(stempelFuer({ datei: shop.datei, ordner: beide }, { topic: 'cachly:hook' }, q())).toEqual({});
  });

  it('Ein Arbeitsbaum (git worktree) ist dasselbe Projekt wie sein Haupt-Repo', () => {
    const { wurzel } = repo('cachly');
    const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: wurzel, stdio: 'ignore' });
    fs.rmSync(path.join(wurzel, '.git'), { recursive: true });
    git('init', '-q');
    git('remote', 'add', 'origin', 'https://github.com/acme/cachly.git');
    git('commit', '-q', '--allow-empty', '-m', 'start');
    const baum = path.join(tmp(), 'wt-fix');
    git('worktree', 'add', '-q', baum);
    expect(stempelFuer({ ordner: [baum] }, { topic: 'a:b' }, q())).toEqual(stempelFuer({ ordner: [wurzel] }, { topic: 'a:b' }, q()));
  });
});

// ── Handkopien ───────────────────────────────────────────────────────────────

const MCP = path.resolve(__dirname, '../../../mcp/src');
const lies = (datei: string) => fs.readFileSync(datei, 'utf8').split('\r\n').join('\n');

/** Eine Vereinbarung auf oberster Ebene, ohne `export`: `const` bis zum Strichpunkt, sonst bis zur schliessenden Klammer. */
function vereinbarung(quelle: string, name: string): string {
  const m = new RegExp(`^(?:export )?(const|function|interface) ${name}\\b.*`, 'm').exec(quelle);
  if (!m) throw new Error(`${name} nicht gefunden`);
  const rest = quelle.slice(m.index).replace(/^export /, '');
  const ende = m[1] === 'const' ? rest.indexOf(';\n') + 1 : m[0].endsWith('}') ? rest.indexOf('\n') : rest.indexOf('\n}\n') + 2;
  return rest.slice(0, ende);
}

// Im oeffentlichen Spiegel der Erweiterung liegt sdk/mcp nicht daneben.
describe.runIf(fs.existsSync(MCP))('Handkopien aus sdk/mcp bleiben wortgleich', () => {
  const hier = lies(path.join(__dirname, 'projektBereich.ts'));

  it('projektId.ts ist projekt-id.ts, nur ohne die Kopfzeilen fuer die Projekt-Bindung', () => {
    const kern = (quelle: string) => quelle.slice(quelle.indexOf('export interface ProjektIdentitaet')).trimEnd();
    const original = lies(path.join(MCP, 'projekt-id.ts'));
    expect(original).toContain('export function projektHeader');
    expect(kern(lies(path.join(__dirname, 'projektId.ts')))).toBe(kern(original.slice(0, original.indexOf('/** HTTP-Header'))));
  });

  it.each([
    ['projekt-bereich.ts', [
      'ProjektStempel', 'MEHRERE', 'ProjektLektion', 'ProjektKontext', 'norm', 'ALLGEMEIN', 'verwandt', 'meint', 'PROJEKT_TAG', 'ABSOLUT', 'stempelVon',
      'fremdesProjekt', 'nenntFremdes', 'Getrennt', 'trenne', 'zaehlung', 'summe', 'registerPfad', 'leseRegister', 'KontextQuellen', 'kontextFuer', 'andereProjekte',
    ]],
    ['stehende-regeln.ts', ['REGEL_ANFANG']],
    ['text-liste.ts', ['textListe']],
    ['schalter.ts', ['abgeschaltet']],
  ])('aus %s', (datei, namen) => {
    const original = lies(path.join(MCP, datei));
    for (const name of namen) expect(vereinbarung(hier, name), name).toBe(vereinbarung(original, name));
  });

  it('beide Fassungen urteilen gleich, auch im Terminal gemerkte Projekte zaehlen', async () => {
    // Ueber eine Variable: Einen festen Pfad loest vitest schon beim Laden auf, und im Spiegel gibt es ihn nicht.
    const quelle = path.join(MCP, 'projekt-bereich.ts');
    const mcp = await import(quelle) as Pick<typeof import('./projektBereich'), 'fremdesProjekt'> & {
      merkeProjekte(ordner: string, heim: string): void;
      projektKontext(ordner: string, q: { heim: string; env: object }): ReturnType<typeof fensterBereich>;
    };
    const eltern = tmp();
    const [cachly] = [repo('cachly', eltern), repo('fambande', eltern)];
    const heim = tmp();
    mcp.merkeProjekte(cachly.wurzel, heim);
    const k = fensterBereich({ ordner: [cachly.wurzel] }, { heim, ...OHNE_ENV })!;
    const original = mcp.projektKontext(cachly.wurzel, { heim, env: {} })!;
    expect([k.id, [...k.fremde]]).toEqual([original.id, [...original.fremde]]);
    expect([...k.fremde.values()]).toEqual(['fambande']);
    for (const l of [{ topic: 'fambande:x' }, { topic: 'cachly:x' }, { topic: 'redis:x' }, { topic: 'x', projekt: FAMBANDE }]) {
      expect(fremdesProjekt(l, k), l.topic).toBe(mcp.fremdesProjekt(l, original));
    }
  });
});
