import { saeubere } from './geheimnisWache';

/**
 * VS Code macht aus `[Text](command:...)` in einer Meldung einen Link, und ein Klick darauf fuehrt den Befehl aus
 * (nachgestellt am 28.12.2026 in VS Code 1.115). Lektionen und Post schreiben auch andere, Fehlertexte und
 * Dateinamen kommen aus dem Repo: Solcher Text geht nur hierdurch in eine Meldung.
 *
 * Ein Leerzeichen zwischen `]` und `(` genuegt, dann erkennt VS Code keinen Link mehr. Zuletzt aufrufen, auf den
 * fertigen Text: Vorher koennte ein entferntes unsichtbares Zeichen die beiden wieder zusammenruecken.
 */
export const ohneLinks = (text: string): string => saeubere(text).replace(/\]\(/g, '] (');
