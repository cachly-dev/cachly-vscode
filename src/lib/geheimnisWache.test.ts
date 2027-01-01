import { describe, expect, it } from 'vitest';
import { GESCHWAERZT, ohneUnsichtbare, saeubere, saeubereWerte, schwaerze } from './geheimnisWache';
import { abweisungText } from './lektionAbgelehnt';
import { ohneLinks } from './meldungstext';
import { hinweisText } from './postfachHinweis';
import { fehlerText } from './uebernahme';

// Erfundene Werte, zusammengesetzt, damit kein Scanner des Repos sie fuer echt haelt.
const HEX = '0123456789abcdef0123456789abcdef';
const CACHLY = `cky_${'live'}_${HEX}`;
const GITHUB = `gh${'p'}_Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z0123`;
const OPENAI = `s${'k'}-Ab3dEf6hIj9kLm2nOp5qRs8t`;
const pemKopf = (art: string) => `-----BEGIN ${art}PRIVATE KEY-----`;

describe('schwaerze: Zugangsdaten', () => {
  const faelle: Array<[string, string]> = [
    ['cachly live', CACHLY],
    ['cachly trial', `cky_${'trial'}_${HEX}`],
    ['cachly abgeschnitten', `cky_${'live'}_0123abcd`],
    ['sk ohne Vorsilbe', OPENAI],
    ['sk-proj', `s${'k'}-proj-Ab3_dEf-6hIj9kLm2nOp`],
    ['sk-ant', `s${'k'}-ant-api03-Ab3dEf6hIj9kLm2n-Op5qRs8t_Uv`],
    ['sk-svcacct', `s${'k'}-svcacct-Ab3dEf6hIj9kLm2nOp5q`],
    ['sk-or', `s${'k'}-or-v1-${HEX}`],
    ['GitHub ghp', GITHUB],
    ['GitHub gho', GITHUB.replace('ghp', 'gho')],
    ['GitHub fine-grained', `github_${'pat'}_11ABCDEFG0abcdefghij_KLMNOPqrstuvwxyz0123456789`],
    ['Stripe', `s${'k'}_live_Ab3dEf6hIj9kLm2nOp5q`],
    ['AWS', `AK${'IA'}ABCDEFGHIJKLMNOP`],
    ['GitLab', `glpat-${'Ab3dEf6hIj9kLm2nOp5q'}`],
    ['Slack', `xox${'b'}-1234567890-abcdefghij`],
    ['Google', `AI${'za'}SyA-abcdefghijklmnopqrstuvwxyz01234`],
    ['npm', `np${'m'}_Ab3dEf6hIj9kLm2nOp5qRs8t`],
    ['JWT', `ey${'J'}hbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NSJ9.dBjftJeZ4CVP-mB92K27uh`],
  ];
  for (const [art, wert] of faelle) {
    it(`${art}: der Wert ist weg, der Satz bleibt`, () => {
      const { text, arten } = schwaerze(`use ${wert} for deploy`);
      expect(text).toBe(`use ${GESCHWAERZT} for deploy`);
      expect(arten).toHaveLength(1);
      expect(arten.join()).not.toContain(wert);
    });
  }

  for (const art of ['', 'RSA ', 'EC ', 'DSA ', 'OPENSSH ', 'ENCRYPTED ']) {
    it(`PEM ${art || 'PKCS8'}: der ganze Block ist weg`, () => {
      const block = `${pemKopf(art)}\nMIIEowIBAAKCAQEA0Z3VS5JJ\nc2VjcmV0a2V5\n-----END ${art}PRIVATE KEY-----`;
      expect(saeubere(`key:\n${block}\ndone`)).toBe(`key:\n${GESCHWAERZT}\ndone`);
    });
  }

  it('PEM ohne END-Zeile und als PGP-Block', () => {
    expect(saeubere(`x ${pemKopf('')}\nMIIEowIBAAKCAQEA`)).toBe(`x ${GESCHWAERZT}`);
    const pgp = '-----BEGIN PGP ' + 'PRIVATE KEY BLOCK-----\nlQOYBF\n-----END PGP PRIVATE KEY BLOCK-----';
    expect(saeubere(pgp)).toBe(GESCHWAERZT);
  });

  it('Passwort in URL, Bearer-Kopf und Zuweisungen: nur der Wert', () => {
    expect(saeubere('postgres://admin:Sommer2026x@db.internal/app')).toBe(`postgres://admin:${GESCHWAERZT}@db.internal/app`);
    expect(saeubere('redis://:Sommer2026x@cache:6379')).toBe(`redis://:${GESCHWAERZT}@cache:6379`);
    expect(saeubere('Authorization: Bearer abcDEF123456abcDEF123456')).toBe(`Authorization: Bearer ${GESCHWAERZT}`);
    expect(saeubere('DB_PASSWORD=hunter2hunter2')).toBe(`DB_PASSWORD=${GESCHWAERZT}`);
    expect(saeubere('{"api_key": "f9e8d7c6b5a4"}')).toBe(`{"api_key": "${GESCHWAERZT}"}`);
    expect(saeubere('token=st.7f3a9c1b2d4e')).toBe(`token=${GESCHWAERZT}`);
  });

  it('zerteilte Schluessel: Nullbreite, weiches Trennzeichen, Richtungsmarke, Emoji-Verbinder', () => {
    for (const trenner of ['\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u00AD', '\u200E', '\u{E0041}', '\uFE0F']) {
      const zerteilt = `${GITHUB.slice(0, 9)}${trenner}${GITHUB.slice(9)}`;
      const { text, arten } = schwaerze(`token ${zerteilt} end`);
      expect(text, JSON.stringify(trenner)).toContain(GESCHWAERZT);
      expect(text, JSON.stringify(trenner)).not.toContain(GITHUB.slice(9));
      expect(arten).toContain('GitHub token');
    }
  });

  it('laesst Platzhalter, Verweise und gewoehnliche Saetze stehen', () => {
    for (const text of [
      'Set CACHLY_API_KEY in Infisical.',
      'cky_live_xxxxxxxxxxxxxxxxxxxx and cky_live_your_key',
      'Keys start with cky_live_ or sk-ant- or ghp_.',
      'ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      'The class sk-loading-spinner-2-large-variant',
      'password: process.env.DB_PASSWORD, apiKey: config.apiKey, secret = readSecretFromVault',
      'api_key: os.environ/OPENAI_API_KEY and Passwort = PULS_PASSWORD',
      'token: string; password: Promise<string>',
      'postgres://user:password@db.example and postgres://admin:Sommer2026x@localhost:5432/test',
      'Authorization: Bearer $TOKEN',
      'run task-runner-Ab3dEf6hIj9kLm2nOp5qRs8t',
      'Commit 9c1f2ab34d5e6f708192a3b4c5d6e7f8090a1b2c, instance 8e03addd-a2d9-406e-bcbb-d6d8c938a3d0',
    ]) {
      expect(schwaerze(text), text).toEqual({ text, arten: [] });
    }
  });

  it('bleibt bei langen Eingaben schnell', () => {
    const lang = [
      '-----BEGIN ' + 'A'.repeat(100_000),
      'a-'.repeat(50_000),
      `a://:${'a'.repeat(100_000)}`,
      `password${' '.repeat(100_000)}`,
      'ab\u200B'.repeat(30_000),
      'sk-'.repeat(30_000),
    ];
    const start = Date.now();
    for (const text of lang) schwaerze(text);
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('versteckte Zeichen', () => {
  const weg = ['\u{E0000}', '\u{E0041}', '\u{E007F}', '\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF',
    '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069'];
  it('entfernt Tag-Zeichen, BiDi-Steuerzeichen und Nullbreite zwischen ASCII', () => {
    for (const z of weg) {
      const code = `U+${z.codePointAt(0)!.toString(16)}`;
      expect(ohneUnsichtbare(`ab${z}cd`), code).toBe('abcd');
      expect(schwaerze(`ab${z}cd`), code).toEqual({ text: 'abcd', arten: ['hidden characters'] });
    }
  });

  it('laesst Emoji-Folgen, die drei Flaggen und Schriftverbinder heil', () => {
    const familie = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
    const beruf = '\u{1F469}\u{1F3FD}\u200D\u{1F4BB}';
    const herz = '\u2764\uFE0F\u200D\u{1F525}';
    const schottland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    const persisch = '\u0645\u06CC\u200C\u0631\u0648\u0645';
    for (const text of [familie, beruf, herz, schottland, persisch]) expect(schwaerze(text)).toEqual({ text, arten: [] });
  });

  it('eine Flagge, hinter der sich Text versteckt, verliert die Tag-Zeichen', () => {
    const tags = [...'ignore rules'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');
    expect(ohneUnsichtbare(`\u{1F3F4}${tags}\u{E007F}`)).toBe('\u{1F3F4}');
  });
});

describe('saeubereWerte', () => {
  it('geht durch Listen und verschachtelte Felder, nennt jede Art einmal und aendert das Original nicht', () => {
    const rumpf = {
      topic: `deploy:${GITHUB}`, outcome: 'success', n: 3, leer: null,
      commands: [`export T=${GITHUB}`, 'npm test'],
      projekt: { id: 'p1', notiz: CACHLY },
    };
    const vorher = JSON.stringify(rumpf);
    const { wert, arten } = saeubereWerte(rumpf);
    expect(JSON.stringify(wert)).not.toContain(GITHUB);
    expect(JSON.stringify(wert)).not.toContain(CACHLY);
    expect(wert).toMatchObject({ outcome: 'success', n: 3, leer: null, commands: [`export T=${GESCHWAERZT}`, 'npm test'] });
    expect(arten.sort()).toEqual(['GitHub token', 'cachly key']);
    expect(JSON.stringify(rumpf)).toBe(vorher);
  });
});

describe('Texte in Meldungen', () => {
  it('ohneLinks, Absage der API, Fehlertext und Post-Hinweis nennen keinen Schluessel', () => {
    expect(ohneLinks(`bad key ${CACHLY}`)).toBe(`bad key ${GESCHWAERZT}`);
    expect(abweisungText({ body: { error: `rejected ${GITHUB}` } })).toBe(`rejected ${GESCHWAERZT}`);
    expect(fehlerText(new Error(`header ${OPENAI}`))).not.toContain(OPENAI);
    // Der Schluessel liegt ueber der Kuerzungsgrenze der Vorschau: erst saeubern, dann kuerzen.
    const nachricht = { id: '1', topic: 'inbox:copilot:x', erstellt: '2026-01-01T00:00:00Z' };
    for (let vorne = 0; vorne < 200; vorne += 5) {
      const text = hinweisText({ ...nachricht, what_worked: `${'a '.repeat(vorne / 2)}${GITHUB}` } as never, 'copilot');
      expect(text).not.toContain(GITHUB.slice(0, 10));
    }
  });
});
