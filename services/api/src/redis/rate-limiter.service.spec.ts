import { RateLimiterService } from './rate-limiter.service';
import type { RedisService } from './redis.service';

function fakeRedis(): RedisService {
  const store = new Map<string, { count: number; ttl: number }>();
  const client = {
    incr: async (key: string) => {
      const entry = store.get(key) ?? { count: 0, ttl: -1 };
      entry.count += 1;
      store.set(key, entry);
      return entry.count;
    },
    expire: async (key: string, seconds: number) => {
      const entry = store.get(key);
      if (entry) entry.ttl = seconds;
      return 1;
    },
    ttl: async (key: string) => store.get(key)?.ttl ?? -1,
  };
  return { client } as unknown as RedisService;
}

describe('RateLimiterService', () => {
  it('allows up to max requests and then blocks with retry-after', async () => {
    const limiter = new RateLimiterService(fakeRedis());
    const options = { max: 2, windowSeconds: 60 };

    await expect(limiter.consume('key', options)).resolves.toMatchObject({
      allowed: true,
      remaining: 1,
    });
    await expect(limiter.consume('key', options)).resolves.toMatchObject({
      allowed: true,
      remaining: 0,
    });
    const blocked = await limiter.consume('key', options);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(60);
  });

  it('tracks separate keys independently', async () => {
    const limiter = new RateLimiterService(fakeRedis());
    const options = { max: 1, windowSeconds: 60 };
    await expect(limiter.consume('a', options)).resolves.toMatchObject({ allowed: true });
    await expect(limiter.consume('b', options)).resolves.toMatchObject({ allowed: true });
    expect((await limiter.consume('a', options)).allowed).toBe(false);
  });

  it('fails open when Redis is unavailable', async () => {
    const broken = {
      client: {
        incr: async () => {
          throw new Error('redis down');
        },
      },
    } as unknown as RedisService;
    const limiter = new RateLimiterService(broken);
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = await limiter.consume('key', { max: 1, windowSeconds: 60 });
    expect(result.allowed).toBe(true);
    warn.mockRestore();
  });
});
