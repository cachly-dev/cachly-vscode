import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { alsLektionen } from './repoInsights';
import { karteHtml, titel } from './repoInsightsKarte';
import { alsKarte, COMMITS, GROSSER_COMMIT, STELLEN, xray, type Befund } from './xray';

const ordner: string[] = [];
const tmp = () => { const p = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cachly-xray-'))); ordner.push(p); return p; };
afterEach(() => { for (const p of ordner.splice(0)) fs.rmSync(p, { recursive: true, force: true }); });

const git = (cwd: string, name: string, ...args: string[]) => execFileSync('git', [
  '-c', `user.name=${name}`, '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args,
], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

type Schritt = [betreff: string, dateien: string[], name?: string];
/** Jeder Schritt schreibt in seine Dateien eine Zeile dazu. */
function repo(schritte: Schritt[]): string {
  const dir = tmp();
  git(dir, 'Test', 'init', '-q');
  schritte.forEach(([betreff, dateien, name = 'Test'], i) => {
    for (const d of dateien) {
      fs.mkdirSync(path.dirname(path.join(dir, d)), { recursive: true });
      fs.appendFileSync(path.join(dir, d), `zeile ${i}\n`);
    }
    git(dir, name, 'add', '-A');
    git(dir, name, 'commit', '-q', '--allow-empty', '-m', betreff);
  });
  return dir;
}
const befund = async (dir: string): Promise<Befund> => {
  const x = await xray(dir);
  if (x.art !== 'befund') throw new Error(x.art);
  return x.befund;
};

/** Alles, was die Zaehlung unterscheiden muss: Bots, Formatierung, Riesen-Commit, Umbenennen, Erzeugtes, Tests, Paare. */
function buntesRepo(): string {
  const dir = repo([
    ['feat: start', ['src/alt.ts', 'src/pay.ts', 'src/a.ts', 'src/b.ts', 'src/weg.ts', 'src/client.gen.ts']],
    ['fix: race in refresh', ['src/alt.ts', 'src/alt.test.ts']],
    ['fix(pay): rounding', ['src/pay.ts', 'src/weg.ts', 'README.md']],
    ['bug: pay twice', ['src/pay.ts', 'src/weg.ts', 'src/client.gen.ts']],
    ['fix: pair', ['src/a.ts', 'src/b.ts', 'src/client.gen.ts']],
    ['fix: pair again', ['src/a.ts', 'src/b.ts']],
    ['fix: bump axios', ['src/pay.ts'], 'dependabot[bot]'],
    ['fix: lint', ['src/pay.ts']],
    ['fix: move everything', Array.from({ length: GROSSER_COMMIT + 1 }, (_, i) => `src/viele/${i}.ts`)],
  ]);
  git(dir, 'Test', 'mv', 'src/alt.ts', 'src/session.ts');
  git(dir, 'Test', 'rm', '-q', 'src/weg.ts');
  git(dir, 'Test', 'commit', '-q', '-m', 'refactor: rename');
  fs.appendFileSync(path.join(dir, 'src/session.ts'), 'noch eine\n');
  git(dir, 'Test', 'commit', '-qam', 'fix: session after rename');
  return dir;
}

describe('Repo X-Ray', () => {
  it('zaehlt Reparaturen je Datei unter ihrem heutigen Namen und laesst weg, was nichts sagt', async () => {
    const b = await befund(buntesRepo());
    expect(b.stellen.map((s) => [s.datei, s.fixe.length, s.mit])).toEqual([
      ['src/a.ts', 2, ['src/b.ts']], ['src/pay.ts', 2, []], ['src/session.ts', 2, []],
    ]);
    expect(b.stellen.find((s) => s.datei === 'src/session.ts')!.fixe.map((f) => f.betreff)).toEqual(['fix: session after rename', 'fix: race in refresh']);
    expect([b.commits, b.fixe, b.ausgelassen]).toEqual([11, 7, { bots: 1, formatierung: 1, gross: 1 }]);
  });

  it('liest hoechstens 100 Commits und zeigt hoechstens fuenf Stellen', async () => {
    expect([COMMITS, STELLEN]).toEqual([100, 5]);
    const dateien = Array.from({ length: 7 }, (_, i) => `src/f${i}.ts`);
    // Je Datei andere Fixes, sonst gelten sie als Paar.
    const b = await befund(repo(dateien.flatMap((d): Schritt[] => [['fix: one', [d]], ['fix: two', [d]]])));
    expect(b.stellen).toHaveLength(5);
  });

  it('kein Repo, kein Commit, kein Ordner: eine Auskunft, kein Fehler', async () => {
    expect(await xray(tmp())).toEqual({ art: 'kein-repo' });
    expect(await xray(repo([]))).toEqual({ art: 'keine-commits' });
    expect(await xray(path.join(tmp(), 'gibt-es-nicht'))).toEqual({ art: 'kein-repo' });
  });

  it('aus einem Unterordner: das ganze Repo, Pfade ab der Wurzel wie im Terminal', async () => {
    const dir = buntesRepo();
    const x = await xray(path.join(dir, 'src'));
    expect(x).toMatchObject({ art: 'befund', wurzel: dir });
    expect((x as { befund: Befund }).befund).toEqual(await befund(dir));
  });
});

describe('In der Karte', () => {
  it('nennt Umfang, Paare und was nicht zaehlt; die Lektion traegt die Paare als Pfade', async () => {
    const karte = alsKarte(await befund(buntesRepo()))!;
    expect(titel(karte)).toBe('3 recurring trouble spots found in your repo');
    const html = karteHtml({ insights: karte, projekt: 'shop', ms: 12, ziel: 'cachly.dev (EU)', verbunden: false, stand: 'offen' });
    expect(html).toContain('7 of the last 11 commits in <b>shop</b> were fixes.');
    expect(html).toContain('Same fixes: src/b.ts');
    expect(html).toContain('This scan ran on your computer in 12 ms and sent nothing.');
    expect(html).toContain('Not counted: 1 bot commit, 1 formatting, 1 with more than 40 code files.');
    expect(alsLektionen(karte).find((l) => l.topic === 'trouble-spot:src-a-ts')!.file_paths).toEqual(['src/a.ts', 'src/b.ts']);
  });

  it('nichts zweimal repariert: keine Karte', async () => {
    expect(alsKarte(await befund(repo([['fix: once', ['src/a.ts']], ['feat: b', ['src/b.ts']]])))).toBeUndefined();
  });

  it('Dateiname und Betreff aus einem fremden Repo kommen nur maskiert in die Seite', async () => {
    const boese = 'src/<img src=x>.ts';
    const karte = alsKarte(await befund(repo([['fix: <script>alert(1)</script>', [boese, 'src/zweite<b>.ts']], ['fix: again', [boese, 'src/zweite<b>.ts']]])))!;
    const html = karteHtml({ insights: karte, projekt: 'x', ms: 1, ziel: 'z', verbunden: false, stand: 'offen' });
    expect(html).not.toMatch(/<img|<script>alert|zweite<b>/);
    expect(html).toContain('Same fixes: src/zweite&lt;b&gt;.ts');
  });
});

// Im oeffentlichen Spiegel der Erweiterung liegt sdk/mcp nicht daneben.
const MCP = path.resolve(__dirname, '../../../mcp/src/xray.ts');
describe.runIf(fs.existsSync(MCP))('dieselben Zahlen wie `cachly xray` im Terminal', () => {
  it('auf demselben Repo derselbe Befund, auch mit .git-blame-ignore-revs und als Klon ohne Dateiinhalte', async () => {
    const mcp = await import(MCP) as { xray(ordner: string): unknown };
    const dir = buntesRepo();
    expect(await xray(dir)).toEqual(mcp.xray(dir));
    fs.writeFileSync(path.join(dir, '.git-blame-ignore-revs'), `# Formatierung\n${git(dir, 'Test', 'rev-parse', 'HEAD').trim()}\n`);
    expect(await xray(dir)).toEqual(mcp.xray(dir));
    git(dir, 'Test', 'config', 'uploadpack.allowFilter', 'true');
    const klon = path.join(tmp(), 'klon');
    git(dir, 'Test', 'clone', '-q', '--no-checkout', '--filter=blob:none', `file://${dir}`, klon);
    const teil = await xray(klon);
    expect(teil).toEqual(mcp.xray(klon));
    expect(teil.art).toBe('befund');
  });

  it('dieselbe Datei ergibt dasselbe Thema, also eine Lektion und nicht zwei', async () => {
    const mcp = await import(MCP) as { thema(datei: string): string };
    const karte = alsKarte(await befund(buntesRepo()))!;
    expect(alsLektionen(karte).map((l) => l.topic)).toEqual(karte.stellen.map((s) => mcp.thema(s.datei)));
  });

  it('leseLog, werteAus und istVonHand sind wortgleich', () => {
    const lies = (datei: string) => fs.readFileSync(datei, 'utf8').split('\r\n').join('\n');
    const [mcp, hier] = [lies(MCP).replace("commitArt(c.betreff) === 'fix'", 'istReparatur(c.betreff)'), lies(path.join(__dirname, 'xray.ts'))];
    const stueck = (quelle: string, von: string, bis: string) => {
      const a = quelle.indexOf(von);
      expect(a, von).toBeGreaterThan(-1);
      return quelle.slice(a, quelle.indexOf(bis, a) + bis.length);
    };
    for (const name of ['leseLog', 'werteAus', 'istVonHand']) expect(stueck(hier, `function ${name}(`, '\n}\n'), name).toBe(stueck(mcp, `function ${name}(`, '\n}\n'));
    for (const name of ['BOT', 'ERZEUGT', 'FORMATIERUNG', 'zaehlt', 'ohneSteuerzeichen', 'FORMAT', 'COMMITS', 'STELLEN', 'GROSSER_COMMIT']) {
      expect(stueck(hier, `const ${name} = `, ';\n').replace(/^export /, ''), name).toBe(stueck(mcp, `const ${name} = `, ';\n'));
    }
  });
});
