import { Injectable } from '@nestjs/common';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const ALGORITHM = 'scrypt';
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;
const HASH_PREFIX = `${ALGORITHM}$`;

function scryptAsync(password: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

/**
 * Password hashing with Node's built-in scrypt (no native dependency).
 * Stored format: `scrypt$<salt base64>$<hash base64>`.
 */
@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const derivedKey = await scryptAsync(password, salt, KEY_LENGTH);
    return `${HASH_PREFIX}${salt.toString('base64')}$${derivedKey.toString('base64')}`;
  }

  async verify(password: string, storedHash: string): Promise<boolean> {
    if (!storedHash.startsWith(HASH_PREFIX)) return false;
    const parts = storedHash.slice(HASH_PREFIX.length).split('$');
    if (parts.length !== 2) return false;
    const [saltPart, hashPart] = parts;
    if (!saltPart || !hashPart) return false;

    let salt: Buffer;
    let expected: Buffer;
    try {
      salt = Buffer.from(saltPart, 'base64');
      expected = Buffer.from(hashPart, 'base64');
    } catch {
      return false;
    }
    if (salt.length === 0 || expected.length === 0) return false;

    const actual = await scryptAsync(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  }
}
