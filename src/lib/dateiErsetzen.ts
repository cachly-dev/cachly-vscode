// Eine Datei in einem Zug ersetzen — vscode-frei, testbar.
//
// `writeFile` leert die Datei zuerst. Ist die Platte voll, stuerzt das Fenster ab
// oder liest gerade ein zweites Fenster (oder ein Hook), steht dort eine halbe
// Datei. Bei `.claude/settings.json` waeren das die Einstellungen des Nutzers.

import { chmod, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';

let laufend = 0;

/**
 * Bricht das Schreiben ab, bleibt die alte Datei ganz. Verlinkte Dateien bleiben
 * verlinkt, die Rechte bleiben (andere Server in einer MCP-Datei koennen
 * Schluessel tragen, ein Git-Hook muss ausfuehrbar bleiben).
 */
export async function ersetzeDatei(pfad: string, inhalt: string): Promise<void> {
  const ziel = await realpath(pfad).catch(() => pfad);
  const modus = await stat(ziel).then((s) => s.mode & 0o777, () => undefined);
  const tmp = `${ziel}.cachly-tmp-${process.pid}-${++laufend}`;
  try {
    await writeFile(tmp, inhalt, 'utf8');
    if (modus !== undefined) await chmod(tmp, modus);
    try {
      await rename(tmp, ziel);
    } catch (e) {
      // Windows haelt eine gerade gelesene Datei fest; eingehaengte Dateien lassen sich nie umbenennen.
      if (!['EPERM', 'EBUSY', 'EACCES', 'EXDEV'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
      await writeFile(ziel, inhalt, 'utf8');
    }
  } finally {
    await rm(tmp, { force: true });
  }
}
