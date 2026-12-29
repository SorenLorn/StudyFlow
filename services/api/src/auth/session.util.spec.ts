import type { Request } from 'express';
import { extractSessionToken, generateSessionToken, hashSessionToken } from './session.util';

function fakeRequest(headers: Record<string, string>, cookies?: Record<string, string>): Request {
  return { headers, cookies } as unknown as Request;
}

describe('session utilities', () => {
  it('generates unique tokens and hashes them deterministically', () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(hashSessionToken(a)).toBe(hashSessionToken(a));
    expect(hashSessionToken(a)).not.toBe(hashSessionToken(b));
  });

  it('prefers a bearer token over the cookie', () => {
    const request = fakeRequest(
      { authorization: 'Bearer bearer-token' },
      { studyflow_session: 'cookie-token' }
    );
    expect(extractSessionToken(request, 'studyflow_session')).toBe('bearer-token');
  });

  it('falls back to the session cookie', () => {
    const request = fakeRequest({}, { studyflow_session: 'cookie-token' });
    expect(extractSessionToken(request, 'studyflow_session')).toBe('cookie-token');
  });

  it('returns undefined when no credentials are present', () => {
    expect(extractSessionToken(fakeRequest({}), 'studyflow_session')).toBeUndefined();
    expect(extractSessionToken(fakeRequest({ authorization: 'Basic abc' }), 'x')).toBeUndefined();
  });
});
