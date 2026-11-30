# deterministic-test-fixtures

[![CI](https://github.com/winplaybox-npm/deterministic-test-fixtures/actions/workflows/ci.yml/badge.svg)](https://github.com/winplaybox-npm/deterministic-test-fixtures/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/deterministic-test-fixtures.svg)](https://www.npmjs.com/package/deterministic-test-fixtures)

Seeded test fixture builders. The same seed gives byte-identical data on every machine and in CI. Output does not depend on the system clock, timezone or locale, and personal-looking values are always clearly synthetic. No runtime dependencies.

## Install

```sh
npm install -D deterministic-test-fixtures
```

## Builders

```ts
import { defineBuilder } from 'deterministic-test-fixtures';

const user = defineBuilder('user', (c) => {
  const p = c.synthetic.person(c.rng);
  return {
    id: c.id(),                           // user_0001, user_0002, ...
    name: p.fullName,
    email: p.email,                       // always @example.com/.org/.net or test.invalid
    roles: ['member'],
    createdAt: c.dates.soon(30),          // within 30 days after 2020-01-01T00:00:00Z
    active: c.rng.bool(0.8),
  };
});

user.build();                                         // seed 'deterministic-test-fixtures'
user.build({ roles: ['admin'] }, { seed: 42 });       // deep-merged override
user.buildList(10, (i) => ({ active: i === 0 }), { seed: 'checkout-spec' });
const admin = user.extend({ roles: ['admin'] });
```

- The factory runs on every build, so nested objects and arrays are never shared between fixtures. Overrides are deep-cloned, merged into plain objects only, and the inputs are not mutated. Arrays replace the default rather than merging.
- Item `n` of builder `name` uses the random stream `seed/name/n`. Adding a builder or reordering calls therefore does not change other fixtures.
- `c.id()` depends only on the sequence number, not on random state.

## Random generator

```ts
import { createRng } from 'deterministic-test-fixtures';
const r = createRng('seed');
r.int(1, 6); r.float(0, 1, 3); r.bool(); r.pick(list); r.shuffle(list); r.sample(list, 3);
r.string(10); r.hex(8); r.uuid(); r.fork('orders');
```

The generator is sfc32 seeded with cyrb128 and uses only 32-bit integer math, so output is identical in Node, browsers, Deno and Bun.

## Synthetic data and dates

`synthetic.person/email/phone/address/ipv4/word/sentence` use reserved domains (RFC 2606), fictional `555-01xx` phone numbers, documentation IP ranges (RFC 5737) and obviously fake names and cities. `dates(rng, epoch)` returns UTC dates computed from a fixed epoch, which defaults to `2020-01-01T00:00:00Z`. Nothing reads `Date.now()` or the host timezone.

## Snapshots and reproducing failures

```ts
import { resolveSeed, stableStringify, withSeed } from 'deterministic-test-fixtures';

const seed = resolveSeed('default-seed');           // FIXTURE_SEED env var wins
await withSeed(seed, async (s) => {
  const orders = order.buildList(50, undefined, { seed: s });
  expect(stableStringify(orders)).toMatchSnapshot(); // sorted keys, ISO dates
});
// on failure: "... [fixtures] seed: default-seed (reproduce with FIXTURE_SEED="default-seed")"
```

Optional Vitest adapter (`vitest` is an optional peer dependency):

```ts
import { testRng, testSeed } from 'deterministic-test-fixtures/vitest';
it('totals', () => {
  const rng = testRng();           // seed = `${FIXTURE_SEED ?? default}/${test name}`
  const items = item.buildList(5, undefined, { seed: testSeed() });
});
```

## Test data is not production randomness

This package is for tests only. Its values are predictable by design: **never** use `createRng`, `uuid()` or `string()` for tokens, passwords, session IDs, database keys or anything security-sensitive. Use `crypto.randomUUID()` / `crypto.getRandomValues()` instead. Different seeds give varied data, but the output is not cryptographically random and not unique across seeds.

## License

MIT
