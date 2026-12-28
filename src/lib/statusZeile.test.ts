import { describe, expect, it } from 'vitest';
import { statusErklaerung, statusText } from './statusZeile';

const z = (lektionen: number, abrufe: number, grenze = 500) => ({ lektionen, abrufe, grenze });

describe('Statusleiste: nur Gezaehltes, was null ist, fehlt', () => {
  it.each([
    [z(65, 12), 'Brain: 65 lessons · 12/500 recalls'],
    [z(65, 12, -1), 'Brain: 65 lessons · 12 recalls'],
    [z(1, 1, -1), 'Brain: 1 lesson · 1 recall'],
    [z(16, 0), 'Brain: 16 lessons'],
    [z(0, 3), 'Brain: 3/500 recalls'],
    [z(0, 0), 'Brain: counts not available'],
  ])('%j', (a, text) => { expect(statusText(a)).toBe(text); });

  it('behauptet keine aktiven Regeln: GET /memory gibt ihre Zahl nicht her', () => {
    expect(statusText(z(65, 12))).not.toMatch(/rule/i);
    expect(statusErklaerung(z(65, 12))).not.toMatch(/rule/i);
  });
});

describe('Erklaerung beim Darueberfahren', () => {
  it('sagt in einer Zeile, was die Zahlen heissen', () => {
    expect(statusErklaerung(z(65, 12))).toBe('Your Brain holds **65 lessons** and was asked **12 of 500 times** this month.');
    expect(statusErklaerung(z(65, 1, -1))).toBe('Your Brain holds **65 lessons** and was asked **1 time** this month.');
    expect(statusErklaerung(z(1, 0))).toBe('Your Brain holds **1 lesson**.');
    expect(statusErklaerung(z(0, 0))).toBe('');
  });

  it('nennt das Projekt, sobald etwas ausgeblendet ist, und was angesehen wurde', () => {
    const woanders = new Map([['fambande', [1, 2]]]);
    expect(statusErklaerung(z(9, 0), { projekt: 'cachly', woanders }))
      .toBe('Your Brain holds **9 lessons**.\n\nFor **cachly**: 2 of other projects kept out \\(fambande 2\\).');
    expect(statusErklaerung(z(65, 0), { projekt: 'cachly', woanders, angesehen: 50 })).toContain('\\(fambande 2\\), counted in the 50 most used.');
    expect(statusErklaerung(z(9, 0), { projekt: 'cachly', woanders: new Map() })).toBe('Your Brain holds **9 lessons**.');
  });

  it('ein boeser Projektname ergibt kein Bild, keinen Link und keine Formatierung', () => {
    const text = statusErklaerung(z(9, 0), { projekt: 'cachly', woanders: new Map([['![x](https://evil.example/p.png)`<img>`**', [1]]]) });
    expect(text).not.toMatch(/(^|[^\\])[![\]<>`]/);
    expect(text.split('\n\n')).toHaveLength(2);
  });
});
