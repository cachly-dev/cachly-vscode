// Die API hat den Schluessel abgelehnt: was der Mensch liest und welcher Knopf
// es behebt.
//
// Bis 0.14.5 las jede 401 und 403 sich als "key expired or revoked". Die API
// nennt den Grund aber im Feld `reason`
// (api/internal/middleware/apikey_auth.go). Bei `instance_mismatch` ist der
// Schluessel in Ordnung und nur die Brain-Kennung falsch: dafuer hilft ein
// neuer Schluessel nicht zuerst, sondern die richtige Kennung.

const BEKANNT = [
  'unknown_key', 'revoked', 'expired', 'trial_claimed', 'account_deleted', 'instance_mismatch',
] as const;

export type SchluesselGrund = (typeof BEKANNT)[number] | 'too_many_failures' | 'rejected';

export interface SchluesselHilfe {
  grund: SchluesselGrund;
  /** Kurz fuer die Statuszeile. */
  kurz: string;
  /** Ein bis zwei Saetze: was los ist. */
  satz: string;
  /** Beschriftung des einen Knopfs. */
  knopf: string;
  /** `anmelden`: Browser-Anmeldung. `kennung`: Brain-Kennung richtigstellen. */
  aktion: 'anmelden' | 'kennung';
}

/** Der Grund einer Antwort, die den Schluessel betrifft; sonst undefined. */
export function grundDerAbweisung(status: number, body: unknown): SchluesselGrund | undefined {
  const reason = body && typeof body === 'object' ? (body as { reason?: unknown }).reason : undefined;
  // 429 ist nur bei der Anmeldebremse ein Schluesselproblem, nicht beim Tempolimit.
  if (status === 429) return reason === 'too_many_failures' ? 'too_many_failures' : undefined;
  if (status !== 401 && status !== 403) return undefined;
  return (BEKANNT as readonly string[]).includes(reason as string) ? (reason as SchluesselGrund) : 'rejected';
}

/** Dasselbe fuer einen geworfenen HTTP-Fehler (`status`, `body`). */
export function hilfeZuFehler(e: unknown): SchluesselGrund | undefined {
  const f = e && typeof e === 'object' ? (e as { status?: unknown; body?: unknown }) : undefined;
  return typeof f?.status === 'number' ? grundDerAbweisung(f.status, f.body) : undefined;
}

const TEXTE: Record<Exclude<SchluesselGrund, 'instance_mismatch'>, { kurz: string; satz: string; knopf: string }> = {
  unknown_key: {
    kurz: 'key not recognised',
    satz: 'cachly does not know this API key. Sign in again to connect your Brain.',
    knopf: 'Reconnect',
  },
  revoked: {
    kurz: 'key removed',
    satz: 'This API key was removed. Sign in again to get a new one.',
    knopf: 'Reconnect',
  },
  expired: {
    kurz: 'key expired',
    satz: 'This API key has expired. Sign in again to get a new one.',
    knopf: 'Reconnect',
  },
  trial_claimed: {
    kurz: 'test Brain moved',
    satz: 'This test Brain was moved into a cachly account. Sign in with that account to keep using it. If that was not you, write to support@cachly.dev.',
    knopf: 'Sign in',
  },
  account_deleted: {
    kurz: 'account deleted',
    satz: 'The account behind this API key was deleted. Sign in again to start a new Brain.',
    knopf: 'Sign in',
  },
  too_many_failures: {
    kurz: 'sign-in paused',
    satz: 'cachly paused sign-ins from this address after too many failed tries. Sign in again to get a fresh key.',
    knopf: 'Reconnect',
  },
  rejected: {
    kurz: 'sign in again',
    satz: 'cachly did not accept this API key. Sign in again to reconnect.',
    knopf: 'Reconnect',
  },
};

/**
 * `kennungBekannt`: Im Heimordner liegt zu genau diesem Schluessel eine andere
 * Brain-Kennung. Dann reicht ein Klick, ohne neue Anmeldung.
 */
export function hilfeZu(grund: SchluesselGrund, kennungBekannt: boolean): SchluesselHilfe {
  if (grund === 'instance_mismatch') {
    return {
      grund,
      kurz: 'wrong Brain ID',
      satz: 'Your API key works, but it belongs to a different Brain than the one set for this workspace.',
      knopf: kennungBekannt ? 'Fix Brain ID' : 'Reconnect',
      aktion: 'kennung',
    };
  }
  return { grund, ...TEXTE[grund], aktion: 'anmelden' };
}
