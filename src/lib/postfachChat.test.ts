import { describe, expect, it, vi } from 'vitest';
import { CHAT_BEFEHL, oeffneImChat, type ChatAbhaengigkeiten } from './postfachChat';
import { hinweisText, istUebergabe } from './postfachHinweis';

function deps(opt: { befehle?: string[]; alleBefehleWirft?: boolean; ausfuehrenWirft?: boolean } = {}) {
  const d = {
    alleBefehle: vi.fn(async () => {
      if (opt.alleBefehleWirft) throw new Error('kaputt');
      return opt.befehle ?? [CHAT_BEFEHL];
    }),
    fuehreAus: vi.fn(async () => { if (opt.ausfuehrenWirft) throw new Error('unbekannt'); }),
    schreibeZwischenablage: vi.fn(async () => {}),
    statusHinweis: vi.fn(),
  } satisfies ChatAbhaengigkeiten;
  return d;
}

describe('oeffneImChat', () => {
  it('fuellt den Chat mit query und fasst die Zwischenablage nicht an', async () => {
    const d = deps();
    expect(await oeffneImChat('TEXT', d)).toBe('chat');
    expect(d.fuehreAus).toHaveBeenCalledWith('workbench.action.chat.open', { query: 'TEXT' });
    expect(d.schreibeZwischenablage).not.toHaveBeenCalled();
    expect(d.statusHinweis).not.toHaveBeenCalled();
  });

  it('kennt der Editor den Befehl nicht: Zwischenablage und Statusleiste, kein Aufruf', async () => {
    const d = deps({ befehle: ['andere.sache'] });
    expect(await oeffneImChat('TEXT', d)).toBe('zwischenablage');
    expect(d.fuehreAus).not.toHaveBeenCalled();
    expect(d.schreibeZwischenablage).toHaveBeenCalledWith('TEXT');
    expect(d.statusHinweis).toHaveBeenCalledTimes(1);
    expect(d.statusHinweis.mock.calls[0][0]).toMatch(/copied/);
  });

  it('wirft der Befehl trotz Eintrag: gleicher Rueckfall', async () => {
    const d = deps({ ausfuehrenWirft: true });
    expect(await oeffneImChat('TEXT', d)).toBe('zwischenablage');
    expect(d.schreibeZwischenablage).toHaveBeenCalledWith('TEXT');
  });

  it('scheitert die Befehlsliste: gleicher Rueckfall', async () => {
    const d = deps({ alleBefehleWirft: true });
    expect(await oeffneImChat('TEXT', d)).toBe('zwischenablage');
    expect(d.fuehreAus).not.toHaveBeenCalled();
  });
});

describe('istUebergabe / hinweisText', () => {
  const basis = { id: 'a', topic: 'inbox:copilot:x', erstellt: '2026-12-09T10:00:00Z', what_worked: 'bitte pruefen', tags: ['from-claude'] };
  it('erkennt kind-handoff, auch gross geschrieben', () => {
    expect(istUebergabe({ ...basis, tags: ['from-claude', 'kind-handoff'] })).toBe(true);
    expect(istUebergabe({ ...basis, tags: ['Kind-Handoff'] })).toBe(true);
    expect(istUebergabe(basis)).toBe(false);
    expect(istUebergabe({ ...basis, tags: undefined })).toBe(false);
  });
  it('Hinweis nennt die Uebergabe', () => {
    expect(hinweisText({ ...basis, tags: ['from-claude', 'kind-handoff'] }, 'copilot')).toContain('New handoff from claude');
    expect(hinweisText(basis, 'copilot')).toContain('New message from claude');
  });
});
