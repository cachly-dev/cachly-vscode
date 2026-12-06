import { describe, expect, it } from 'vitest';
import { abweisungText, istLektionAbgelehnt } from './lektionAbgelehnt';

describe('409 auf /learn', () => {
  it('nur 409 ist eine endgueltige Absage der Lektion', () => {
    expect(istLektionAbgelehnt({ status: 409, body: {} })).toBe(true);
    for (const s of [200, 400, 401, 403, 404, 429, 500]) expect(istLektionAbgelehnt({ status: s })).toBe(false);
    expect(istLektionAbgelehnt(new Error('timeout'))).toBe(false);
    expect(istLektionAbgelehnt(null)).toBe(false);
  });
  it('der Text kommt aus `error` der API', () => {
    expect(abweisungText({ status: 409, body: { error: 'topic already exists as team lesson', code: 'topic_exists_team' } })).toBe('topic already exists as team lesson');
    expect(abweisungText({ status: 409, body: null })).toMatch(/another writer/);
    expect(abweisungText({ status: 409, body: { error: '  ' } })).toMatch(/another writer/);
  });
});
