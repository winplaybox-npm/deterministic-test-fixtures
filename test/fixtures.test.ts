import { describe, expect, it } from 'vitest';
import { cloneData, createRng, dates, defineBuilder, mergeData, resolveSeed, stableStringify, synthetic, withSeed } from '../src/index.js';
import { testRng, testSeed } from '../src/vitest.js';

interface User {
  id: string;
  name: string;
  email: string;
  roles: string[];
  profile: { bio: string; tags: string[]; createdAt: Date };
  active: boolean;
}

const userBuilder = defineBuilder<User>('user', (c) => {
  const p = c.synthetic.person(c.rng);
  return {
    id: c.id(),
    name: p.fullName,
    email: p.email,
    roles: ['member'],
    profile: { bio: c.synthetic.sentence(c.rng, 4), tags: c.rng.sample(['a', 'b', 'c', 'd'], 2), createdAt: c.dates.soon(10) },
    active: c.rng.bool(0.8),
  };
});

describe('rng', () => {
  it('same seed gives identical sequences; different seeds differ', () => {
    const seq = (s: string | number) => {
      const r = createRng(s);
      return [r.next(), r.int(1, 100), r.string(8), r.uuid(), r.float(0, 10)];
    };
    expect(seq('a')).toEqual(seq('a'));
    expect(seq(42)).toEqual(seq('42'));
    expect(seq('a')).not.toEqual(seq('b'));
  });

  it('golden values are stable across runtimes', () => {
    const r = createRng('golden');
    expect([r.next(), r.int(0, 1000), r.string(12), r.hex(8), r.uuid(), r.shuffle([1, 2, 3, 4, 5])]).toMatchInlineSnapshot(`
      [
        0.6333265907596797,
        643,
        "LB92Tqy2Z1Ft",
        "d3aa603b",
        "013f0d9f-742c-4021-8603-e584c6f44fd0",
        [
          5,
          2,
          1,
          3,
          4,
        ],
      ]
    `);
  });

  it('ranges, pick, shuffle and fork', () => {
    const r = createRng('ranges');
    for (let i = 0; i < 2000; i++) {
      const n = r.int(-3, 3);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(3);
      const f = r.next();
      expect(f >= 0 && f < 1).toBe(true);
    }
    const counts = new Map<number, number>();
    for (let i = 0; i < 7000; i++) counts.set(r.int(0, 6), (counts.get(r.int(0, 6)) ?? 0) + 1);
    expect(counts.size).toBe(7);
    const input = [1, 2, 3, 4];
    const shuffled = r.shuffle(input);
    expect(input).toEqual([1, 2, 3, 4]);
    expect([...shuffled].sort()).toEqual(input);
    expect(() => r.pick([])).toThrow(RangeError);
    expect(() => r.int(2, 1)).toThrow(RangeError);
    expect(() => createRng(Number.NaN)).toThrow(RangeError);
    const parent1 = createRng('p');
    const parent2 = createRng('p');
    parent2.next();
    expect(parent1.fork('x').next()).toBe(parent2.fork('x').next());
    expect(r.uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('synthetic data', () => {
  it('uses reserved domains, fictional phones and documentation IPs', () => {
    const r = createRng('pii');
    for (let i = 0; i < 200; i++) {
      expect(synthetic.email(r)).toMatch(/@(example\.(com|org|net)|test\.invalid)$/);
      expect(synthetic.phone(r)).toMatch(/^\+1-\d{3}-555-01\d{2}$/);
      expect(synthetic.ipv4(r)).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/);
    }
  });

  it('dates come from a fixed epoch, not the clock', () => {
    const d = dates(createRng('d'));
    const s = d.soon(1);
    expect(s.getTime()).toBeGreaterThanOrEqual(Date.UTC(2020, 0, 1));
    expect(s.getTime()).toBeLessThanOrEqual(Date.UTC(2020, 0, 2));
    expect(d.between('2024-02-28T00:00:00Z', '2024-03-01T00:00:00Z').toISOString()).toMatch(/^2024-0[23]/);
    expect(() => d.between('2024-02-01', '2024-01-01')).toThrow(RangeError);
    expect(dates(createRng('x'), new Date('2030-06-01T00:00:00Z')).isoDate(0)).toBe('2030-06-01');
  });
});

describe('builders', () => {
  it('deterministic output and byte-equal snapshots', () => {
    const a = stableStringify(userBuilder.buildList(3, undefined, { seed: 7 }));
    const b = stableStringify(userBuilder.buildList(3, undefined, { seed: 7 }));
    expect(a).toBe(b);
    expect(a).not.toBe(stableStringify(userBuilder.buildList(3, undefined, { seed: 8 })));
    expect(userBuilder.build(undefined, { seed: 'golden' })).toMatchInlineSnapshot(`
      {
        "active": false,
        "email": "alan.placeholder654@example.com",
        "id": "user_0001",
        "name": "Alan Placeholder",
        "profile": {
          "bio": "Kilo golf charlie bravo.",
          "createdAt": 2020-01-05T21:25:59.000Z,
          "tags": [
            "c",
            "b",
          ],
        },
        "roles": [
          "member",
        ],
      }
    `);
  });

  it('is independent of timezone and locale', () => {
    const original = process.env.TZ;
    const outputs: string[] = [];
    try {
      for (const tz of ['UTC', 'America/Los_Angeles', 'Asia/Kolkata', 'Pacific/Chatham']) {
        process.env.TZ = tz;
        outputs.push(stableStringify(userBuilder.buildList(5, undefined, { seed: 'tz' })));
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
    expect(new Set(outputs).size).toBe(1);
  });

  it('overrides deep-merge without mutating or sharing nested state', () => {
    const a = userBuilder.build({ profile: { tags: ['x'] } });
    const b = userBuilder.build();
    expect(a.profile.tags).toEqual(['x']);
    expect(a.profile.bio).toBe(b.profile.bio);
    a.roles.push('admin');
    a.profile.tags.push('y');
    const c = userBuilder.build();
    expect(c.roles).toEqual(['member']);
    expect(c.profile.tags).toEqual(b.profile.tags);
    expect(c.profile).not.toBe(b.profile);
    const shared = { tags: ['t'] };
    const d = userBuilder.build({ profile: shared });
    d.profile.tags.push('mut');
    expect(shared.tags).toEqual(['t']);
  });

  it('buildList: sequence ids, per-index overrides, extend', () => {
    const list = userBuilder.buildList(3, (i) => ({ active: i === 0 }));
    expect(list.map((u) => u.id)).toEqual(['user_0001', 'user_0002', 'user_0003']);
    expect(list.map((u) => u.active)).toEqual([true, false, false]);
    expect(new Set(list.map((u) => u.email)).size).toBe(3);
    const admin = userBuilder.extend({ roles: ['admin'] });
    expect(admin.build().roles).toEqual(['admin']);
    expect(admin.build().email).toBe(userBuilder.build().email);
    const tagged = userBuilder.extend((c) => ({ profile: { tags: [c.rng.pick(['p', 'q'])] } }));
    expect(tagged.build({}, { seed: 1 })).toEqual(tagged.build({}, { seed: 1 }));
    expect(() => userBuilder.buildList(-1)).toThrow(RangeError);
  });

  it('merge/clone ignore prototype keys', () => {
    const merged = mergeData({ a: 1 }, JSON.parse('{"__proto__":{"polluted":true},"b":2}')) as Record<string, unknown>;
    expect(merged).toEqual({ a: 1, b: 2 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const d = new Date(0);
    expect(cloneData({ d }).d).not.toBe(d);
  });
});

describe('seed reproduction', () => {
  it('resolveSeed prefers the env var', () => {
    process.env.FIXTURE_SEED_TEST = 'from-env';
    expect(resolveSeed('fallback', 'FIXTURE_SEED_TEST')).toBe('from-env');
    delete process.env.FIXTURE_SEED_TEST;
    expect(resolveSeed('fallback', 'FIXTURE_SEED_TEST')).toBe('fallback');
  });

  it('withSeed annotates failures', async () => {
    await expect(withSeed('s1', () => { throw new Error('boom'); })).rejects.toThrow(/seed: s1 \(reproduce with FIXTURE_SEED="s1"\)/);
    await expect(withSeed('s1', (s) => s + '!')).resolves.toBe('s1!');
  });

  it('stableStringify sorts keys and rejects cycles', () => {
    expect(stableStringify({ b: 1, a: { d: new Date(0), c: 1n } }, 0)).toBe('{"a":{"c":"1n","d":"1970-01-01T00:00:00.000Z"},"b":1}');
    const cyc: Record<string, unknown> = {};
    cyc.self = cyc;
    expect(() => stableStringify(cyc)).toThrow(/circular/);
  });

  it('vitest adapter derives seeds from the test name', () => {
    expect(testSeed('base')).toBe('base/seed reproduction > vitest adapter derives seeds from the test name');
    expect(testRng('base').next()).toBe(createRng(testSeed('base')).next());
  });
});
