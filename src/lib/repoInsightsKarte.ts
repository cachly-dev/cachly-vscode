// Die Karte "Repo Insights" als HTML: Befund, ein Knopf, und wortgleich, was der Knopf speichert.
// Alles aus dem Repo (Pfade, Betreffs) ist fremder Text und wird maskiert. Rein, ohne `vscode`.
//
// VS Code gibt einer Ansicht in der Seitenleiste oft nur 120 Pixel Hoehe (gemessen 27.12.2026: Der Knopf lag
// ausserhalb). Deshalb steht der Knopf in einer festen Fusszeile, darueber rollt der Befund, und in niedrigen
// Ansichten rueckt er zusammen.

import { alsLektionen, beleg, type RepoInsights } from './repoInsights';

/**
 * offen: noch nichts geklickt. wartet: Die Lektionen liegen auf diesem Rechner, das Brain fehlt noch
 * oder antwortet nicht. gespeichert: Sie sind beim Server angekommen.
 */
export type KartenStand = 'offen' | 'wartet' | 'gespeichert';

export interface KartenAngaben {
  insights: RepoInsights;
  projekt: string;
  /** Gemessene Dauer von `git log` und Auswertung. */
  ms: number;
  /** Wohin der Knopf speichert, z. B. "cachly.dev (EU)" oder der eigene Rechner. */
  ziel: string;
  verbunden: boolean;
  stand: KartenStand;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const zahl = (n: number, eins: string, viele = `${eins}s`) => `${n} ${n === 1 ? eins : viele}`;

export function titel(i: RepoInsights): string {
  switch (i.art) {
    case 'fehlerstellen': return `${zahl(i.stellen.length, 'recurring trouble spot')} found in your repo`;
    case 'fixe': return `${zahl(i.fixe.length, 'recent fix', 'recent fixes')} your AI should know`;
    case 'aenderungen': return `${zahl(i.stellen.length, 'file changes', 'files change')} all the time in your repo`;
  }
}

function unterzeile({ insights: i, projekt }: KartenAngaben): string {
  const wo = `the last ${zahl(i.commits, 'commit')} in <b>${esc(projekt)}</b>`;
  if (i.art === 'fehlerstellen') return `${i.fixCommits} of ${wo} were fixes. These files came back.`;
  if (i.art === 'fixe') return `${i.fixCommits} of ${wo} were fixes.`;
  return `Counted over ${wo}.`;
}

function zeilen(i: RepoInsights): string {
  if (i.art === 'fixe') {
    return i.fixe.map((c) => `<li><span class="name">${esc(c.betreff)}</span><span class="beleg">${esc(beleg(c))}</span></li>`).join('');
  }
  const von = (s: RepoInsights['stellen'][number]) => (i.art === 'fehlerstellen' ? s.fixe.length : s.aenderungen);
  const max = Math.max(...i.stellen.map(von), 1);
  return i.stellen.map((s, n) => {
    const ordner = s.datei.split('/');
    const name = ordner.pop() ?? s.datei;
    const letzter = s.fixe[0];
    return `<li>
      <button class="datei" data-cmd="oeffne" data-index="${n}" title="Open ${esc(s.datei)}">
        <span class="name">${esc(name)}</span><span class="ordner">${esc(ordner.join('/'))}</span>
      </button>
      <span class="zahl">${zahl(von(s), i.art === 'fehlerstellen' ? 'fix' : 'change', i.art === 'fehlerstellen' ? 'fixes' : 'changes')}</span>
      <span class="balken"><span style="width:${Math.round((von(s) / max) * 100)}%"></span></span>
      ${letzter && i.art === 'fehlerstellen' ? `<span class="beleg">${esc(letzter.betreff)} (${esc(beleg(letzter))})</span>` : ''}
      ${s.mit?.length ? `<span class="beleg">Same fixes: ${esc(s.mit.slice(0, 2).join(', '))}${s.mit.length > 2 ? ` and ${zahl(s.mit.length - 2, 'more file')}` : ''}</span>` : ''}
    </li>`;
  }).join('');
}

/** Feste Fusszeile. Vor dem Klick steht dort, was wohin geht, danach der Stand. */
function fusszeile({ insights, ziel, verbunden, stand }: KartenAngaben): string {
  const knopf = (art: 'haupt' | 'ruhig', cmd: string, text: string) => `<button class="${art}" data-cmd="${cmd}">${text}</button>`;
  switch (stand) {
    case 'offen':
      return `<div class="knoepfe">${knopf('haupt', 'verankern', `Save<span class="lang"> to my ${verbunden ? '' : 'free '}Brain</span>`)}${knopf('ruhig', 'schliessen', 'Not now')}</div>
      <p class="klein">Saves ${zahl(alsLektionen(insights).length, 'lesson')} to ${esc(ziel)}</p>`;
    case 'wartet':
      return `<p class="wartet" role="status">Kept on this computer. ${verbunden ? 'It is saved as soon as your Brain answers.' : 'It is saved right after you sign in.'}</p>
      <div class="knoepfe">${knopf('haupt', 'verankern', verbunden ? 'Try again' : 'Sign in and save')}</div>`;
    case 'gespeichert':
      return `<p class="fertig" role="status"><span class="gruen">&#10003;</span> Saved. Every AI connected to this Brain can read it now.</p>
      <div class="knoepfe">${knopf('ruhig', 'brain', 'Open Brain')}${knopf('ruhig', 'schliessen', 'Close')}</div>`;
  }
}

/** Wo gelesen wurde und der genaue Wortlaut der Lektionen. Nach dem Klick unnoetig. */
function kleingedrucktes({ insights, ms, verbunden, stand }: KartenAngaben): string {
  if (stand !== 'offen') return '';
  return `<p class="klein">This scan ran on your computer in ${ms} ms and sent nothing.${verbunden ? '' : ' Saving opens the browser once, to sign in.'}${insights.hinweis ? ` ${esc(insights.hinweis)}` : ''}</p>
    <details><summary>Show exactly what is saved</summary>
      ${alsLektionen(insights).map((l) => `<p><code>${esc(l.topic)}</code><br/>${esc(l.what_worked)}</p>`).join('')}
    </details>`;
}

export function karteHtml(k: KartenAngaben): string {
  const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const { konventionen } = k.insights;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style>
    body { display: flex; flex-direction: column; height: 100vh; box-sizing: border-box; margin: 0; padding: 0; font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); line-height: 1.45; }
    main { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 8px 14px; }
    footer { flex: none; padding: 8px 14px 10px; border-top: 1px solid var(--vscode-sideBarSectionHeader-border, var(--vscode-editorWidget-border, rgba(128,128,128,.25))); }
    h1 { font-size: 1.25em; font-weight: 600; line-height: 1.3; margin: 0; }
    p { margin: 6px 0; }
    ol { list-style: none; margin: 12px 0; padding: 0; display: grid; gap: 12px; }
    li { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 10px; align-items: baseline; }
    button { font: inherit; cursor: pointer; }
    button:focus-visible, summary:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
    .datei { all: unset; cursor: pointer; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .datei:hover .name { text-decoration: underline; }
    .datei:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
    .name { font-weight: 600; overflow-wrap: anywhere; }
    .ordner { margin-left: 6px; color: var(--vscode-descriptionForeground); font-size: 0.9em; }
    /* Die Warnfarbe allein ist im hellen Schema zu blass fuer Schrift (3,0:1). */
    .zahl { color: var(--vscode-foreground); color: color-mix(in srgb, var(--vscode-editorWarning-foreground, #cca700) 55%, var(--vscode-foreground)); font-weight: 600; white-space: nowrap; }
    .balken { grid-column: 1 / -1; height: 4px; margin: 4px 0 3px; border-radius: 2px; background: var(--vscode-editorWidget-border, rgba(128,128,128,.25)); overflow: hidden; }
    .balken span { display: block; height: 100%; border-radius: 2px; background: var(--vscode-editorWarning-foreground, #cca700); }
    .beleg { grid-column: 1 / -1; color: var(--vscode-descriptionForeground); font-size: 0.9em; overflow-wrap: anywhere; }
    .unter, .klein, .konvention, details { color: var(--vscode-descriptionForeground); }
    .klein, .konvention, details { font-size: 0.9em; }
    .knoepfe { display: flex; gap: 8px; }
    footer .klein { margin: 5px 0 0; }
    .haupt { flex: 1 1 auto; padding: 5px 12px; border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; background: var(--vscode-button-background); color: var(--vscode-button-foreground); font-weight: 600; }
    .haupt:hover { background: var(--vscode-button-hoverBackground); }
    .haupt:disabled { opacity: 0.6; cursor: default; }
    .ruhig { padding: 5px 12px; border: 1px solid var(--vscode-button-border, transparent); border-radius: 3px; background: var(--vscode-button-secondaryBackground, transparent); color: var(--vscode-button-secondaryForeground, var(--vscode-foreground)); white-space: nowrap; }
    .ruhig:hover { background: var(--vscode-button-secondaryHoverBackground, transparent); }
    .fertig, .wartet { margin: 0 0 8px; font-weight: 600; }
    .gruen { color: var(--vscode-testing-iconPassed, var(--vscode-charts-green, #4ade80)); }
    summary { cursor: pointer; }
    code { font-family: var(--vscode-editor-font-family); font-size: 0.95em; overflow-wrap: anywhere; }
    details p { overflow-wrap: anywhere; }
    /* Niedrige Ansicht: Der Befund rueckt zusammen, damit er ohne Rollen ueber die Knoepfe passt. */
    @media (max-height: 380px) {
      main { padding: 2px 14px; }
      h1 { font-size: 1.1em; line-height: 1.25; }
      .unter { margin: 2px 0; }
      ol { margin: 3px 0 2px; gap: 2px; }
      .balken { height: 2px; margin: 1px 0; }
      li .datei ~ .beleg { display: none; }
      footer { padding: 6px 14px 5px; }
      footer .klein { margin-top: 3px; }
    }
    @media (max-height: 180px) { .unter { display: none; } }
    @media (max-width: 250px) { .lang { display: none; } }
  </style>
</head>
<body>
  <main>
    <h1>${esc(titel(k.insights))}</h1>
    <p class="unter">${unterzeile(k)}</p>
    <ol>${zeilen(k.insights)}</ol>
    ${konventionen.map((s) => `<p class="konvention">&#10003; ${esc(s)}</p>`).join('')}
    ${kleingedrucktes(k)}
  </main>
  <footer>${fusszeile(k)}</footer>
<script nonce="${nonce}">
  (function () {
    const vscodeApi = acquireVsCodeApi();
    document.addEventListener('click', function (e) {
      const el = e.target && e.target.closest ? e.target.closest('[data-cmd]') : null;
      if (!el) return;
      if (el.classList.contains('haupt')) el.disabled = true;
      vscodeApi.postMessage({ cmd: el.getAttribute('data-cmd'), index: Number(el.getAttribute('data-index')) });
    });
  })();
</script>
</body>
</html>`;
}
