// Gilt fuer jede Testdatei (vitest.config.ts, setupFiles): schaltet die
// Netzsperre ein und laesst den Test scheitern, der ins Netz wollte.

import { afterAll, afterEach } from 'vitest';
import * as os from 'os';
import * as path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const KERN = fileURLToPath(new URL('./netzsperre.cjs', import.meta.url));
const sperre = createRequire(import.meta.url)(KERN) as { pruefe(wo: string): void };

// Kindprozesse (Hook-Skripte, Start-Import) erben die Sperre.
process.env.CACHLY_NETZSPERRE_LOG = path.join(os.tmpdir(), `cachly-netzsperre-${process.pid}-${Date.now()}.log`);
const laden = `--require "${KERN.replace(/\\/g, '/')}"`;
if (!process.env.NODE_OPTIONS?.includes(laden)) {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, laden].filter(Boolean).join(' ');
}

afterEach(() => sperre.pruefe('dieser Test oder ein Nachlaeufer davor'));
afterAll(() => sperre.pruefe('nach dem letzten Test der Datei'));
