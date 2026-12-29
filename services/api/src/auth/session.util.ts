import { createHash, randomBytes } from 'node:crypto';
import type { Request } from 'express';

/** Generates an opaque, URL-safe session token (256 bits of entropy). */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Sessions are stored by SHA-256 hash so a database leak does not expose tokens. */
export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Extracts the session token from `Authorization: Bearer` or the session cookie. */
export function extractSessionToken(request: Request, cookieName: string): string | undefined {
  const header = request.headers.authorization;
  if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) {
    const token = header.slice(7).trim();
    if (token.length > 0) return token;
  }
  const cookies = (request as Request & { cookies?: Record<string, string | undefined> }).cookies;
  const fromCookie = cookies?.[cookieName];
  return fromCookie && fromCookie.length > 0 ? fromCookie : undefined;
}
