// Bindet "Repo Insights" an VS Code: einmal je Arbeitsbereich von selbst, danach nur auf Befehl.
// Was gelesen wird, steht in lib/repoInsights.ts, wie es aussieht, in lib/repoInsightsKarte.ts.
// Der Repo X-Ray (lib/xray.ts) zeigt seinen Befund in derselben Ansicht, aber nur auf Befehl.

import * as path from 'path';
import * as vscode from 'vscode';
import { alsLektionen, leseRepoInsights, type InsightLektion, type RepoInsights } from './lib/repoInsights';
import { karteHtml, type KartenAngaben } from './lib/repoInsightsKarte';
import { ohneLinks } from './lib/meldungstext';
import { mehrzahl } from './lib/quittung';
import { alsKarte, COMMITS as XRAY_COMMITS, xray } from './lib/xray';

export const ANSICHT = 'cachly.repoInsightsView';
export const BEFEHL = 'cachly.repoInsights';
export const XRAY_BEFEHL = 'cachly.repoXray';
/** Bedingung an der Ansicht (package.json): Ohne Ergebnis gibt es sie nicht. */
const VORHANDEN = 'cachly.hasRepoInsights';
/** In workspaceState: Dieser Arbeitsbereich hat seine Karte schon gesehen. */
export const GEZEIGT_MARKE = 'cachly.repoInsightsShown';

export interface Anbindung {
  findeGitWurzel(ordner: string): Promise<string | undefined>;
  /** Darf sich die Erweiterung gerade von selbst melden (Ruhemodus, gemeinsames Budget)? */
  darfSichMelden(): boolean;
  ziel(): { name: string; verbunden: boolean };
  /** Reiht die Lektionen aus diesem Ordner ein und schickt sie ab; ohne Brain beginnt die Anmeldung. */
  speichere(lektionen: InsightLektion[], ordner: string): Promise<void>;
  /** Liegt noch eine dieser Lektionen auf diesem Rechner? */
  wartet(): boolean;
  /** Ruft `zeichne`, sobald sich am Brain etwas geaendert hat. */
  beiAenderung(zeichne: () => void): void;
  log(text: string, ...rest: unknown[]): void;
}

interface Karte { titel: string; ordner: string; insights: RepoInsights; ms: number; geklickt: boolean }

/** Erfuellt sich, sobald feststeht, ob die Karte bei diesem Start von selbst aufging. */
export function registriereRepoInsights(context: vscode.ExtensionContext, a: Anbindung): Promise<boolean> {
  if (typeof vscode.window.registerWebviewViewProvider !== 'function') return Promise.resolve(false);
  let karte: Karte | undefined;
  let ansicht: vscode.WebviewView | undefined;
  let gezeichnet = '';

  const zeichne = () => {
    if (!karte || !ansicht) return;
    const { name, verbunden } = a.ziel();
    const angaben: KartenAngaben = {
      insights: karte.insights, projekt: path.basename(karte.ordner), ms: karte.ms, ziel: name, verbunden,
      stand: !karte.geklickt ? 'offen' : a.wartet() ? 'wartet' : 'gespeichert',
    };
    // VS Code laedt die Seite bei jeder Zuweisung neu. Ohne Aenderung flackerte sie nur und klappte den Wortlaut zu.
    const neu = JSON.stringify(angaben);
    if (neu === gezeichnet) return;
    gezeichnet = neu;
    ansicht.title = karte.titel;
    ansicht.webview.html = karteHtml(angaben);
  };

  const oeffne = async (index: number | undefined) => {
    const datei = karte?.insights.stellen[index ?? -1]?.datei;
    if (!karte || !datei) return;
    try {
      await vscode.window.showTextDocument(vscode.Uri.file(path.join(karte.ordner, datei)));
    } catch {
      void vscode.window.showInformationMessage(ohneLinks(`🧠 cachly: ${datei} is no longer in this folder. It was renamed or deleted.`));
    }
  };

  const empfange = async (msg: { cmd?: string; index?: number } | undefined) => {
    switch (msg?.cmd) {
      case 'oeffne': return oeffne(msg.index);
      case 'brain': return void vscode.commands.executeCommand('cachly.showBrainHealth');
      case 'schliessen':
        karte = undefined;
        return void vscode.commands.executeCommand('setContext', VORHANDEN, false);
      case 'verankern': {
        if (!karte) return;
        const neu = karte.geklickt ? [] : alsLektionen(karte.insights);
        karte.geklickt = true;
        await a.speichere(neu, karte.ordner);
        gezeichnet = ''; // Die Seite hat den Knopf beim Klick gesperrt. Neu gezeichnet geht er wieder.
        return zeichne();
      }
    }
  };

  /** Legt die Karte in die Ansicht. Ergebnis: Ging sie auf? */
  const zeige = async (neu: Karte, gefragt: boolean): Promise<boolean> => {
    karte = neu;
    await context.workspaceState.update(GEZEIGT_MARKE, true);
    await vscode.commands.executeCommand('setContext', VORHANDEN, true);
    // Oeffnet die Seitenleiste, ohne den Cursor aus dem Editor zu holen. Im Ruhemodus wartet die Karte dort.
    const offen = gefragt || a.darfSichMelden();
    if (offen) await vscode.commands.executeCommand(`${ANSICHT}.focus`, { preserveFocus: !gefragt });
    zeichne();
    return offen;
  };

  /**
   * `gefragt`: Der Mensch hat den Befehl gerufen. Von selbst laeuft es hoechstens einmal je Arbeitsbereich.
   * Ergebnis: Ging die Karte auf?
   */
  const starte = async (gefragt: boolean): Promise<boolean> => {
    if (!gefragt) {
      if (!vscode.workspace.getConfiguration('cachly').get<boolean>('repoInsights', true)) return false;
      if (context.workspaceState.get<boolean>(GEZEIGT_MARKE, false)) return false;
    }
    const beginn = Date.now();
    let gefunden: Karte | undefined;
    for (const { uri } of vscode.workspace.workspaceFolders ?? []) {
      if (uri.scheme !== 'file' || !(await a.findeGitWurzel(uri.fsPath))) continue;
      const insights = await leseRepoInsights(uri.fsPath);
      if (insights) { gefunden = { titel: 'Repo Insights', ordner: uri.fsPath, insights, ms: Date.now() - beginn, geklickt: false }; break; }
    }
    if (!gefragt && karte) return false; // inzwischen hat der Mensch selbst gefragt: seine Karte bleibt
    if (!gefunden) {
      a.log('repo insights: nothing to show');
      if (gefragt) void vscode.window.showInformationMessage('🧠 cachly: no repeated fixes in the last 30 commits of this folder.');
      return false;
    }
    a.log(`repo insights: ${gefunden.insights.art}, ${gefunden.insights.commits} commits read in ${gefunden.ms} ms on this computer`);
    return zeige(gefunden, gefragt);
  };

  /** Repo X-Ray: der Ordner der offenen Datei zuerst, sonst der erste mit einem Befund. */
  const durchleuchte = async (): Promise<void> => {
    const aktiv = vscode.window.activeTextEditor?.document.uri;
    const vorn = aktiv && vscode.workspace.getWorkspaceFolder(aktiv);
    const ordner = [...(vorn ? [vorn] : []), ...(vscode.workspace.workspaceFolders ?? [])].filter(({ uri }) => uri.scheme === 'file').map(({ uri }) => uri.fsPath);
    const beginn = Date.now();
    let gelesen = 0;
    const gefunden = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: `cachly: reading the last ${XRAY_COMMITS} commits` },
      async (): Promise<Karte | undefined> => {
        for (const o of new Set(ordner)) {
          const x = await xray(o);
          if (x.art !== 'befund') continue;
          gelesen ||= x.befund.commits;
          const insights = alsKarte(x.befund);
          if (insights) return { titel: 'Repo X-Ray', ordner: x.wurzel, insights, ms: Date.now() - beginn, geklickt: false };
        }
        return undefined;
      },
    );
    a.log(`repo x-ray: ${gefunden ? `${gefunden.insights.stellen.length} trouble spots` : 'nothing to show'}, ${gelesen} commits read in ${Date.now() - beginn} ms on this computer`);
    if (gefunden) { await zeige(gefunden, true); return; }
    void vscode.window.showInformationMessage(gelesen
      ? `🧠 cachly: no file was fixed twice in the last ${mehrzahl(gelesen, 'commit')}. Read on this computer, nothing was sent.`
      : '🧠 cachly: no commits to read here. Repo X-Ray needs git and a folder with a Git repository.');
  };

  a.beiAenderung(zeichne);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ANSICHT, {
      resolveWebviewView: (v) => {
        ansicht = v;
        gezeichnet = '';
        v.webview.options = { enableScripts: true };
        v.webview.onDidReceiveMessage((m) => void empfange(m as { cmd?: string; index?: number }));
        v.onDidDispose(() => { ansicht = undefined; });
        zeichne();
      },
    }),
    vscode.commands.registerCommand(BEFEHL, () => starte(true)),
    vscode.commands.registerCommand(XRAY_BEFEHL, durchleuchte),
  );
  return starte(false).catch((e: Error) => { a.log('repo insights failed', e.message); return false; });
}
