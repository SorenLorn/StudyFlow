import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes and verifies a password', async () => {
    const hash = await service.hash('correct horse battery staple');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(service.verify('correct horse battery staple', hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await service.hash('password-one');
    await expect(service.verify('password-two', hash)).resolves.toBe(false);
  });

  it('uses a unique salt per hash', async () => {
    const first = await service.hash('same-password');
    const second = await service.hash('same-password');
    expect(first).not.toBe(second);
    await expect(service.verify('same-password', first)).resolves.toBe(true);
    await expect(service.verify('same-password', second)).resolves.toBe(true);
  });

  it('rejects malformed stored hashes', async () => {
    await expect(service.verify('x', '')).resolves.toBe(false);
    await expect(service.verify('x', 'plain-text')).resolves.toBe(false);
    await expect(service.verify('x', 'scrypt$only-one-part')).resolves.toBe(false);
    await expect(service.verify('x', 'scrypt$c2FsdA==$')).resolves.toBe(false);
  });
});
