import { generateId, ulid } from './ids';

describe('ids', () => {
  it('generates a 26-character Crockford base32 ULID', () => {
    const value = ulid(Date.UTC(2026, 11, 29));
    expect(value).toHaveLength(26);
    expect(value).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('sorts by timestamp', () => {
    const earlier = ulid(1_700_000_000_000);
    const later = ulid(1_700_000_001_000);
    expect(earlier < later).toBe(true);
  });

  it('prefixes generated ids', () => {
    expect(generateId('note')).toMatch(/^note_[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(generateId('ws')).toMatch(/^ws_[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('generates unique ids', () => {
    const values = new Set(Array.from({ length: 200 }, () => generateId('usr')));
    expect(values.size).toBe(200);
  });
});
