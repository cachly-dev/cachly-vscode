import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // 20 s statt der Voreinstellung 5 s (22.12.2026). warteBis() in extension.test.ts
    // wartet bis zu 8 s je Bedingung; auf einem ausgelasteten Runner riss die Voreinstellung
    // den Test mittendrin ab (PR #1844: "Test timed out in 5000ms"). Der abgerissene Test
    // lief im Hintergrund weiter und schrieb seine Kennung in die Projekte der beiden
    // naechsten Tests (vscode-9), die dann ebenfalls rot wurden.
    testTimeout: 20000,
    // Kein Test darf ins Netz: nur localhost, 127.0.0.1 und [::1] (14.12.2026).
    setupFiles: ['./src/__fixtures__/netzsperre.setup.ts'],
    // Jede Einrichtung in den Tests (writeWorkspaceFiles) wuerde sonst einen echten
    // Start-Import starten (lib/startwissen.ts). Der fragt die Test-Gegenstelle bis zu
    // 90 s lang ab und schreibt Anfragen in die Protokolle spaeterer Tests (23.10.2026).
    // Die Tests des Start-Imports schalten ihn ausdruecklich ein (src/lib/startwissen.test.ts).
    env: { CACHLY_STARTWISSEN: '0' },
    // Untergrenze 1 Worker: Die Runner auf node-4 setzen seit 27.11.2026
    // VITEST_MAX_THREADS/FORKS=3 gegen Ueberlast. vitest 2.x nimmt als Untergrenze
    // sonst "Kerne minus 1" (11) und bricht mit "minThreads and maxThreads must
    // not conflict" ab, bevor ein Test laeuft.
    poolOptions: { threads: { minThreads: 1 }, forks: { minForks: 1 } },
  },
});
