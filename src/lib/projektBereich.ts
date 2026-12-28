// Zu welchem Projekt gehoert eine Lektion, und gehoert sie hierher? (28.12.2026)
//
// Ein Brain bedient oft mehrere Projekte. Seit 0.14.85 blendet der MCP-Server Lektionen anderer Projekte aus, aber nur
// mit BELEG, nie auf Verdacht: Stempel, dann Thema oder Tag, dann absolute Pfade, und die letzten beiden nur bei einem
// BEKANNTEN Projekt. Regel, Messung und Auswege stehen in sdk/mcp/src/projekt-bereich.ts.
//
// Die Erweiterung kann das Paket nicht importieren. Der obere Teil dieser Datei ist deshalb eine Handkopie, und
// projektBereich.test.ts vergleicht sie Wort fuer Wort. Eigen ist nur der untere Teil: was ein Editorfenster anders
// macht als eine Sitzung im Terminal.
//
// Hier wird nur gelesen. Das Register der Projekte (~/.cachly/projekte.json) schreiben der MCP-Server und die Hooks.

import { readFileSync } from 'fs';
import { join } from 'path';
import { ermittleProjektIdentitaet } from './projektId';

// ── Handkopien aus sdk/mcp/src ───────────────────────────────────────────────

/** = REGEL_ANFANG in stehende-regeln.ts */
const REGEL_ANFANG = /^(rule|rules|regel|regeln|forbidden|guardrail|guardrails):/i;

/** = textListe in text-liste.ts */
function textListe(wert: unknown): string[] {
  if (typeof wert === 'string') return wert.trim() ? [wert] : [];
  return Array.isArray(wert) ? wert.filter((x): x is string => typeof x === 'string') : [];
}

/** = abgeschaltet in schalter.ts */
function abgeschaltet(name: string, env: Record<string, string | undefined> = process.env): boolean {
  return ['0', 'off', 'aus', 'false'].includes(String(env[name] ?? '').trim().toLowerCase());
}

/** Woher eine Lektion stammt. `id` wie im Kopf X-Cachly-Project-Id (projekt-id.ts). */
export interface ProjektStempel { id: string; name?: string }

/** In mehr als einem Projekt gelernt oder bestaetigt: gilt ueberall. */
export const MEHRERE = 'mehrere';

export interface ProjektLektion { topic?: unknown; tags?: unknown; file_paths?: unknown; projekt?: unknown }

export interface ProjektKontext {
  id: string;
  /** Der eigene Name und die Namen aus CACHLY_PROJEKT_AUCH, in Vergleichsform. */
  eigen: string[];
  /** Bekannte andere Projekte: Vergleichsform -> Anzeigename. */
  fremde: Map<string, string>;
}

/** Vergleichsform: `Kanzlei_Kompass` und `kanzlei-kompass` sind dasselbe Projekt. */
const norm = (s: unknown): string => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// Woerter, die ein Sachgebiet benennen. Ein Repo darf so heissen; als Themenanfang sagen sie nichts ueber ein Projekt.
const ALLGEMEIN = new Set((
  'app apps api web website site www docs blog infra infrastructure deploy deployment build ci cd test tests testing e2e db database data sql auth login '
  + 'security config docker kubernetes k8s terraform ansible redis valkey postgres postgresql mysql sqlite mongo node react next nextjs vue python django '
  + 'golang rust java kotlin swift php laravel ruby android ios mobile desktop cli sdk server service services client backend frontend ui ux design core common '
  + 'shared lib libs utils tools tooling scripts plugin plugins extension vscode git github gitlab npm playwright vitest jest cypress stripe mail email cache '
  + 'queue worker search upload monitoring metrics logging logs tls ssl http cors oauth jwt keycloak nginx llm agent agents claude cursor codex gemini copilot '
  + 'demo example examples template starter playground sandbox notes misc main project projects release migration error errors feature rule rules regel regeln '
  + 'workflow runner registry windows linux macos open simple super smart cloud platform dashboard admin landing marketing'
).split(' '));

/** Teilen sich zwei Repos ein Produkt? `cachly` und `cachly-brain`, `shop-api` und `shop-web`. */
function verwandt(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`)) return true;
  const [x, y] = [a.split('-')[0]!, b.split('-')[0]!];
  return x === y && x.length >= 4 && !ALLGEMEIN.has(x);
}

/** Meint dieses Wort (Themenanfang, Tag) das Projekt? Ein Teil des Namens genuegt ab fuenf Zeichen: `kanzlei:` fuer kanzlei-kompass. */
const meint = (wort: string, projekt: string): boolean => !ALLGEMEIN.has(wort)
  && (wort === projekt || wort.startsWith(`${projekt}-`) || (wort.length >= 5 && projekt.split('-').includes(wort)));

const PROJEKT_TAG = /^(?:project|projekt|repo|product|produkt):(.+)$/i;
const ABSOLUT = /^(?:\/|~\/|[a-z]:\/)/;

function stempelVon(l: ProjektLektion): ProjektStempel | null {
  const p = l.projekt as ProjektStempel | null | undefined;
  return p && typeof p === 'object' && typeof p.id === 'string' && p.id ? p : null;
}

/** Name des fremden Projekts, zu dem die Lektion belegt gehoert, sonst null. */
export function fremdesProjekt(l: ProjektLektion, k: ProjektKontext): string | null {
  const stempel = stempelVon(l);
  if (stempel) {
    const name = norm(stempel.name);
    return stempel.id === MEHRERE || stempel.id === k.id || k.eigen.some((e) => verwandt(name, e)) ? null : stempel.name || 'another project';
  }
  if (k.fremde.size === 0) return null;
  const thema = String(l.topic ?? '');
  const rest = REGEL_ANFANG.test(thema) ? norm(thema.replace(REGEL_ANFANG, '')) : norm(thema.split(':')[0]);
  const worte = [rest, ...(REGEL_ANFANG.test(thema) ? [rest.split('-')[0]!] : []), ...textListe(l.tags).flatMap((t) => PROJEKT_TAG.exec(t)?.slice(1).map(norm) ?? [])];
  const pfade = textListe(l.file_paths).map((p) => p.replace(/\\/g, '/').toLowerCase()).filter((p) => ABSOLUT.test(p)).map((p) => p.split('/').map(norm));
  // Das eigene Projekt geht vor: ein Beleg fuer hier wiegt mehr als einer fuer woanders.
  if (k.eigen.some((e) => worte.some((w) => meint(w, e)) || pfade.some((p) => p.includes(e)))) return null;
  for (const [n, name] of k.fremde) {
    if (worte.some((w) => meint(w, n)) || (pfade.length > 0 && pfade.every((p) => p.includes(n)))) return name;
  }
  return null;
}

/** Nennt die Frage ein anderes Projekt beim vollen Namen? Dann will der Mensch dorthin sehen. */
export function nenntFremdes(frage: string, k: ProjektKontext): boolean {
  const f = `-${norm(frage)}-`;
  return [...k.fremde.keys()].some((n) => n.length > 2 && f.includes(`-${n}-`));
}

export interface Getrennt<L> {
  /** Was gezeigt werden darf, in der alten Reihenfolge. */
  hier: L[];
  /** Was ausgeblendet ist, je Projekt. */
  woanders: Map<string, L[]>;
}

/** Trennt eine Liste. Ohne Kontext, oder wenn die Frage ein anderes Projekt nennt, bleibt alles, wie es war. */
export function trenne<L extends ProjektLektion>(alle: L[], k: ProjektKontext | null | undefined, frage = ''): Getrennt<L> {
  const woanders = new Map<string, L[]>();
  if (!k || nenntFremdes(frage, k)) return { hier: alle, woanders };
  const hier = alle.filter((l) => {
    const p = fremdesProjekt(l, k);
    if (p) woanders.set(p, [...(woanders.get(p) ?? []), l]);
    return !p;
  });
  return { hier, woanders };
}

/** "fambande 8, kanzlei-kompass 3": die groessten zuerst, hoechstens drei beim Namen. */
export function zaehlung(woanders: ReadonlyMap<string, readonly unknown[]>): string {
  const je = [...woanders].map(([p, l]) => [p, l.length] as const).sort((a, b) => b[1] - a[1]);
  const rest = je.slice(3).reduce((s, [, n]) => s + n, 0);
  return [...je.slice(0, 3).map(([p, n]) => `${p} ${n}`), ...(rest ? [`others ${rest}`] : [])].join(', ');
}

export const summe = (woanders: ReadonlyMap<string, readonly unknown[]>): number => [...woanders.values()].reduce((s, l) => s + l.length, 0);

export const registerPfad = (heim: string): string => join(heim, '.cachly', 'projekte.json');

function leseRegister(heim: string): Record<string, string> {
  try {
    const p = (JSON.parse(readFileSync(registerPfad(heim), 'utf8')) as { projekte?: unknown }).projekte;
    return p && typeof p === 'object' ? p as Record<string, string> : {};
  } catch {
    return {};
  }
}

export interface KontextQuellen {
  heim: string;
  /** Der Bestand: seine Stempel nennen weitere Projekte. */
  lektionen?: readonly ProjektLektion[];
  /** Projekte, die die API an dieses Brain gebunden hat (bound_projects). */
  gebunden?: ReadonlyArray<{ project_id?: string; project_name?: string } | null> | null;
  /** Weitere Projekte, die zu dieser Sitzung gehoeren. */
  auch?: readonly string[];
  env?: Record<string, string | undefined>;
}

/** Dasselbe fuer ein Projekt, dessen Kennung schon feststeht. */
export function kontextFuer(ich: { id: string; name?: string } | null | undefined, q: Omit<KontextQuellen, 'heim'> & { heim?: string }): ProjektKontext | null {
  const env = q.env ?? process.env;
  if (!ich?.name || abgeschaltet('CACHLY_PROJEKT_TRENNUNG', env)) return null;
  const eigen = [ich.name, ...(q.auch ?? []), ...String(env.CACHLY_PROJEKT_AUCH ?? '').split(',')].map(norm).filter(Boolean);
  return { id: ich.id, eigen, fremde: andereProjekte(ich.id, eigen, q) };
}

/** Jedes bekannte Projekt ausser dem eigenen. Ohne `heim` (HTTP-Modus) nur, was Bestand und API nennen. */
export function andereProjekte(id: string, eigen: string[], q: Omit<KontextQuellen, 'heim'> & { heim?: string }): Map<string, string> {
  const fremde = new Map<string, string>();
  const dazu = (pid: unknown, name: unknown) => {
    const n = norm(name);
    if (n && pid !== id && pid !== MEHRERE && !eigen.some((e) => verwandt(n, e))) fremde.set(n, String(name));
  };
  for (const [pid, name] of Object.entries(q.heim ? leseRegister(q.heim) : {})) dazu(pid, name);
  for (const g of q.gebunden ?? []) dazu(g?.project_id, g?.project_name);
  for (const l of q.lektionen ?? []) { const s = stempelVon(l); if (s) dazu(s.id, s.name); }
  return fremde;
}

// ── Im Editor ────────────────────────────────────────────────────────────────

/** Wo gearbeitet wird: die Datei, um die es geht, und die offenen Ordner des Fensters. */
export interface Fenster { datei?: string; ordner: readonly string[] }

type Quellen = Omit<KontextQuellen, 'auch'>;
type Projekt = ProjektStempel & { name: string };

/** Das Git-Projekt zu einer Datei oder einem Ordner. Ausserhalb von Git keines: Der Ordnername ist privat. */
function gitProjekt(pfad: string | undefined): Projekt | undefined {
  const ich = ermittleProjektIdentitaet(pfad);
  return ich?.name ? { id: ich.id, name: ich.name } : undefined;
}

/** Die Projekte des Fensters, jedes einmal. */
function offeneProjekte({ ordner }: Fenster): Projekt[] {
  const je = new Map<string, Projekt>();
  for (const p of ordner.map(gitProjekt)) if (p && !je.has(p.id)) je.set(p.id, p);
  return [...je.values()];
}

/**
 * Der Rahmen fuer dieses Fenster, oder null: kein Git-Projekt, oder abgeschaltet. Das Projekt der Datei gibt die Sicht
 * vor, sonst das erste im Fenster. Was nebeneinander offen ist, gehoert zusammen: Nichts davon wird ausgeblendet.
 */
export function fensterBereich(f: Fenster, q: Quellen): ProjektKontext | null {
  const offen = offeneProjekte(f);
  return kontextFuer(gitProjekt(f.datei) ?? offen[0], { ...q, auch: offen.map((p) => p.name) });
}

/**
 * Der Stempel fuer eine Lektion, die hier gespeichert wird: Feld `projekt` im Rumpf von POST /learn. Die Datei
 * entscheidet, sonst das einzige Projekt im Fenster. Kein Stempel, wenn mehrere offen sind und keine Datei sagt, welches
 * gemeint ist, oder wenn Thema, Tags oder Pfade ein anderes bekanntes Projekt nennen (`fambande:deploy`).
 */
export function stempelFuer(f: Fenster, l: ProjektLektion, q: Quellen): { projekt?: ProjektStempel } {
  const offen = offeneProjekte(f);
  const hier = gitProjekt(f.datei) ?? (offen.length === 1 ? offen[0] : undefined);
  if (!hier) return {};
  const nachbarn = offen.map((p) => ({ project_id: p.id, project_name: p.name }));
  const k = kontextFuer(hier, { ...q, gebunden: [...(q.gebunden ?? []), ...nachbarn] });
  return k && fremdesProjekt({ topic: l.topic, tags: l.tags, file_paths: l.file_paths }, k) ? {} : { projekt: hier };
}
