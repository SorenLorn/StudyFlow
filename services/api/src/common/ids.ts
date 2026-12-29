import { randomBytes } from 'node:crypto';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export type IdPrefix =
  'usr' | 'ses' | 'mem' | 'ws' | 'col' | 'note' | 'doc' | 'run' | 'apr' | 'call';

function encodeTime(timestampMs: number): string {
  let remaining = timestampMs;
  let encoded = '';
  for (let i = 0; i < 10; i += 1) {
    encoded = CROCKFORD[remaining % 32] + encoded;
    remaining = Math.floor(remaining / 32);
  }
  return encoded;
}

function encodeRandom(length: number): string {
  // 32 divides 256, so masking a random byte yields a uniform 5-bit digit.
  const bytes = randomBytes(length);
  let encoded = '';
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[i] ?? 0;
    encoded += CROCKFORD[byte & 31];
  }
  return encoded;
}

/** Generates a prefixed, lexicographically time-sortable ULID. */
export function ulid(now: number = Date.now()): string {
  return encodeTime(now) + encodeRandom(16);
}

export function generateId(prefix: IdPrefix, now: number = Date.now()): string {
  return `${prefix}_${ulid(now)}`;
}
