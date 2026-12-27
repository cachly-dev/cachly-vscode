// Das Modul `os` fuer die Tests: Der Heimordner ist ein Temp-Ordner, nie der echte.
//
// Er haengt am Ablauf des Tests, nicht an einer globalen Variable. Die Erweiterung aus dem vorigen Test arbeitet noch, wenn der naechste
// beginnt: Am 26.12.2026 legte sie ihren Schluessel dabei in dessen Heimordner, und `main` wurde rot.

import { AsyncLocalStorage } from 'async_hooks';
import * as path from 'path';

/**
 * In beforeEach, vor dem ersten await: `heimordner.enterWith(ordner)`.
 *
 * Er haengt an globalThis: lade() ruft vi.resetModules(), danach laedt fakeVscode.ts diese Datei neu. Ein zweiter
 * Speicher daneben waere immer leer.
 */
const global = globalThis as { __cachlyTestHeimordner?: AsyncLocalStorage<string> };
export const heimordner = (global.__cachlyTestHeimordner ??= new AsyncLocalStorage<string>());

export function fakeOs(orig: typeof import('os')) {
  const homedir = () => heimordner.getStore() ?? path.join(orig.tmpdir(), 'cachly-test-kein-heim');
  return { ...orig, homedir, default: { ...orig, homedir } };
}
