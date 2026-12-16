import { describe, expect, it } from 'vitest';
import { ADRESSE_SCHWELLE, adresseCtaFaellig } from './adresse';

const TEST = 'cky_trial_Zk3x9QpL7mNb2VcRt5YwHd8F';
const KONTO = 'cky_live_Qw8rTy2uIo5pAs7dFg4hJk1l';

describe('adresseCtaFaellig: Verknuepfen-Angebot ab der ersten Lektion', () => {
  it('Schwelle ist 1 (vorher 5)', () => {
    expect(ADRESSE_SCHWELLE).toBe(1);
  });

  it('0 Lektionen: kein Angebot', () => {
    expect(adresseCtaFaellig({ lessons: 0, imNotbetrieb: false, apiKey: TEST })).toBe(false);
  });

  it('1 Lektion auf einem Sofort-Test: Angebot', () => {
    expect(adresseCtaFaellig({ lessons: 1, imNotbetrieb: false, apiKey: TEST })).toBe(true);
  });

  it('4 Lektionen (vorher noch zu wenig): Angebot', () => {
    expect(adresseCtaFaellig({ lessons: 4, imNotbetrieb: false, apiKey: TEST })).toBe(true);
  });

  it('im Notbetrieb: kein Angebot, auch mit Lektionen', () => {
    expect(adresseCtaFaellig({ lessons: 50, imNotbetrieb: true, apiKey: TEST })).toBe(false);
  });

  it('bereits verknuepftes Konto (cky_live_): kein Angebot', () => {
    expect(adresseCtaFaellig({ lessons: 50, imNotbetrieb: false, apiKey: KONTO })).toBe(false);
  });

  it('kein Schluessel: kein Angebot', () => {
    expect(adresseCtaFaellig({ lessons: 50, imNotbetrieb: false, apiKey: '' })).toBe(false);
  });
});
