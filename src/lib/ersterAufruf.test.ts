import { describe, expect, it, vi } from 'vitest';
import { ersterBrainAufruf, meldeErstenAufrufEinmal, ERSTER_AUFRUF_MERKER } from './ersterAufruf';

const ID = '8e03addd-a2d9-406e-bcbb-d6d8c938a3d0';

describe('ersterBrainAufruf', () => {
  it('ruft die eigene Instanz mit dem Schluessel an und meldet Erfolg', async () => {
    const hole = vi.fn().mockResolvedValue({ id: ID, status: 'running' });
    const r = await ersterBrainAufruf(hole, 'https://api.cachly.dev/', 'cky_live_x', ID);
    expect(r).toEqual({ ok: true, grund: 'ok' });
    expect(hole).toHaveBeenCalledWith(`https://api.cachly.dev/api/v1/instances/${ID}`, 'cky_live_x');
  });
  it('ruft nichts an ohne gueltige Kennung oder Schluessel', async () => {
    const hole = vi.fn();
    expect(await ersterBrainAufruf(hole, 'https://a', 'k', '../x')).toEqual({ ok: false, grund: 'keine-instanz' });
    expect(await ersterBrainAufruf(hole, 'https://a', '', ID)).toEqual({ ok: false, grund: 'keine-instanz' });
    expect(hole).not.toHaveBeenCalled();
  });
  it('meldet keinen Erfolg bei leerer Antwort, Netzfehler oder Abweisung', async () => {
    expect(await ersterBrainAufruf(async () => null, 'https://a', 'k', ID)).toEqual({ ok: false, grund: 'fehler' });
    expect(await ersterBrainAufruf(async () => { throw new Error('netz'); }, 'https://a', 'k', ID)).toEqual({ ok: false, grund: 'fehler' });
    expect(await ersterBrainAufruf(async () => { throw Object.assign(new Error('x'), { status: 401 }); }, 'https://a', 'k', ID))
      .toEqual({ ok: false, grund: 'abgewiesen' });
  });
});

describe('meldeErstenAufrufEinmal', () => {
  function bau(hole: () => Promise<unknown>, gesetzt = false) {
    const z = { melde: 0, merker: gesetzt };
    return {
      z,
      d: {
        hole,
        merkerGesetzt: () => z.merker,
        setzeMerker: () => { z.merker = true; },
        melde: () => { z.melde++; },
      },
    };
  }

  it('meldet bei Erfolg einmal und setzt den Merker', async () => {
    const { z, d } = bau(async () => ({ id: ID }));
    expect((await meldeErstenAufrufEinmal(d, 'https://x', 'k', ID)).ok).toBe(true);
    await meldeErstenAufrufEinmal(d, 'https://x', 'k', ID);
    expect(z.melde).toBe(1);
    expect(z.merker).toBe(true);
  });

  it('setzt bei Fehlschlag keinen Merker (naechster Start versucht es erneut)', async () => {
    const { z, d } = bau(async () => { throw Object.assign(new Error('x'), { status: 503 }); });
    expect((await meldeErstenAufrufEinmal(d, 'https://x', 'k', ID)).ok).toBe(false);
    expect(z.melde).toBe(0);
    expect(z.merker).toBe(false);
  });

  it('ruft nichts, wenn der Merker schon steht', async () => {
    let n = 0;
    const { z, d } = bau(async () => { n++; return {}; }, true);
    await meldeErstenAufrufEinmal(d, 'https://x', 'k', ID);
    expect(n).toBe(0);
    expect(z.melde).toBe(0);
    expect(ERSTER_AUFRUF_MERKER).toBe('ersterAufrufGemeldet');
  });
});
