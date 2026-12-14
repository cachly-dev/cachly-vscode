import { describe, expect, it } from 'vitest';
import { grundDerAbweisung, hilfeZu, hilfeZuFehler } from './schluesselHilfe';

describe('grundDerAbweisung', () => {
  it('nimmt das Feld reason der API', () => {
    for (const reason of ['unknown_key', 'revoked', 'expired', 'trial_claimed', 'account_deleted'] as const) {
      expect(grundDerAbweisung(401, { error: 'x', reason })).toBe(reason);
    }
    expect(grundDerAbweisung(403, { reason: 'instance_mismatch' })).toBe('instance_mismatch');
    expect(grundDerAbweisung(429, { reason: 'too_many_failures' })).toBe('too_many_failures');
  });

  it('401/403 ohne oder mit unbekanntem Grund: allgemein "rejected"', () => {
    expect(grundDerAbweisung(401, null)).toBe('rejected');
    expect(grundDerAbweisung(403, { error: 'nope' })).toBe('rejected');
    expect(grundDerAbweisung(401, { reason: 'etwas_neues' })).toBe('rejected');
  });

  it('kein Schluesselproblem: 429 ohne Bremse, 404, 500, Netzfehler', () => {
    expect(grundDerAbweisung(429, { reason: 'rate_limited' })).toBeUndefined();
    expect(grundDerAbweisung(429, null)).toBeUndefined();
    expect(grundDerAbweisung(404, null)).toBeUndefined();
    expect(grundDerAbweisung(500, { reason: 'unknown_key' })).toBeUndefined();
    expect(grundDerAbweisung(0, null)).toBeUndefined();
  });
});

describe('hilfeZu: was der Mensch liest und welcher Knopf es behebt', () => {
  it('falsche Brain-Kennung heisst NICHT "abgelaufen" und bietet die Kennung an', () => {
    const h = hilfeZu('instance_mismatch', true);
    expect(h.aktion).toBe('kennung');
    expect(h.knopf).toBe('Fix Brain ID');
    expect(h.satz).toMatch(/your API key works/i);
    expect(`${h.kurz} ${h.satz}`).not.toMatch(/expired|removed|revoked/i);
  });

  it('falsche Brain-Kennung ohne passendes Paar im Heimordner: neu anmelden', () => {
    const h = hilfeZu('instance_mismatch', false);
    expect(h.aktion).toBe('kennung');
    expect(h.knopf).toBe('Reconnect');
  });

  it('unbekannter, entfernter, abgelaufener Schluessel: je eigener Satz, ein Klick zur Anmeldung', () => {
    const saetze = new Set<string>();
    for (const g of ['unknown_key', 'revoked', 'expired', 'trial_claimed', 'account_deleted', 'too_many_failures', 'rejected'] as const) {
      const h = hilfeZu(g, false);
      expect(h.aktion).toBe('anmelden');
      expect(['Reconnect', 'Sign in']).toContain(h.knopf);
      saetze.add(h.satz);
    }
    expect(saetze.size).toBe(7);
  });

  it('uebernommenes Test-Brain nennt den Weg, falls man es nicht selbst war', () => {
    expect(hilfeZu('trial_claimed', false).satz).toContain('support@cachly.dev');
  });

  it('keine langen Gedankenstriche in sichtbaren Texten', () => {
    for (const g of ['unknown_key', 'revoked', 'expired', 'trial_claimed', 'account_deleted', 'too_many_failures', 'instance_mismatch', 'rejected'] as const) {
      const h = hilfeZu(g, true);
      expect(`${h.kurz}${h.satz}${h.knopf}`).not.toMatch(/[—–]/);
    }
  });
});

describe('hilfeZuFehler', () => {
  it('liest Status und Koerper eines HTTP-Fehlers', () => {
    const e = Object.assign(new Error('HTTP 401'), { status: 401, body: { reason: 'revoked' } });
    expect(hilfeZuFehler(e)).toBe('revoked');
    expect(hilfeZuFehler(new Error('timeout'))).toBeUndefined();
    expect(hilfeZuFehler(undefined)).toBeUndefined();
  });
});
