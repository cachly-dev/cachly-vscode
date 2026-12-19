import { describe, expect, it } from 'vitest';
import { geraeteFrist } from './geraeteFrist';

describe('geraeteFrist', () => {
  it('wartet die 30 Minuten des Servers ab, nicht nur 10', () => {
    const f = geraeteFrist(1800, 5);
    expect(f.abstandMs).toBe(5000);
    expect(f.versuche).toBe(360);
  });
  it('ohne Angaben: 10 Minuten im Abstand von 5 s (wie bisher)', () => {
    expect(geraeteFrist(undefined, undefined)).toEqual({ abstandMs: 5000, versuche: 120 });
  });
  it('begrenzt Frist (1 h) und Abstand (5 bis 15 s)', () => {
    expect(geraeteFrist(999999, 1).versuche).toBe(720);
    expect(geraeteFrist(60, 60)).toEqual({ abstandMs: 15000, versuche: 4 });
  });
  it('ignoriert Muell', () => {
    expect(geraeteFrist('x', NaN)).toEqual({ abstandMs: 5000, versuche: 120 });
    expect(geraeteFrist(-5, 0)).toEqual({ abstandMs: 5000, versuche: 120 });
  });
});
