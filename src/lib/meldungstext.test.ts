import { describe, expect, it } from 'vitest';
import { ohneLinks } from './meldungstext';
import { hinweisText, sammelText, type PostfachNachricht } from './postfachHinweis';

/** So findet VS Code Links in einer Meldung: LINK_REGEX in src/vs/base/common/linkedText.ts. */
const VSCODE_LINK = /\[([^\]]+)\]\(((?:https?:\/\/|command:|file:)[^\)\s]+)(?: (["'])(.+?)(\3))?\)/gi;
const links = (text: string) => [...text.matchAll(VSCODE_LINK)].length;
const BOESE = '[the fix](command:workbench.action.terminal.sendSequence?%7B%22text%22%3A%22id%22%7D)';

describe('fremder Text in einer Meldung', () => {
  it('ohne Schutz waere es ein Link, mit ihm bleibt es Text', () => {
    expect(links(BOESE)).toBe(1);
    for (const text of [BOESE, `a ${BOESE} b ${BOESE}`, '[x](https://a.example)', '[x](file:///etc/passwd "t")', '[[x](command:a)](command:b)', '[x]](command:a)']) {
      expect(links(ohneLinks(text)), text).toBe(0);
    }
  });

  it('gewoehnlicher Text bleibt, wie er ist', () => {
    for (const text of ['🧠 First Brain hit! cachly: brought back 2 lessons (docker:layer-cache +1).', 'arr[0] (see docs)', '']) expect(ohneLinks(text)).toBe(text);
  });

  it('Post: Text und Absender, auch mit unsichtbaren Zeichen oder breiten Klammern dazwischen', () => {
    const post = (mehr: Partial<PostfachNachricht>): PostfachNachricht => ({ id: '1', topic: 'inbox:copilot:x', erstellt: '2026-12-28T00:00:00Z', tags: ['from-x'], ...mehr });
    for (const n of [
      post({ what_worked: BOESE }),
      post({ what_worked: BOESE.replace('](', ']\u200b(') }),
      post({ what_worked: BOESE.replace('](', '\uFF3D\uFF08') }),
      post({ tags: [`from-${BOESE}`] }),
      post({ tags: [], author: BOESE }),
    ]) {
      expect(links(hinweisText(n, 'copilot'))).toBe(0);
      expect(links(sammelText([n, n, n, n], 'copilot'))).toBe(0);
    }
  });
});
