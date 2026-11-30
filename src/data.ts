import type { Rng } from './rng.js';

/** Clearly synthetic values: reserved domains (RFC 2606), fictional 555-01xx phone numbers, documentation IPs (RFC 5737). */
const FIRST = ['Ada', 'Alan', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara', 'Ken', 'Frances', 'Edsger', 'Radia', 'Donald', 'Hedy', 'Tim', 'Katherine', 'John'];
const LAST = ['Testwell', 'Sample', 'Fixture', 'Mockford', 'Stubbs', 'Placeholder', 'Example', 'Dummy', 'Specimen', 'Prototype'];
const DOMAINS = ['example.com', 'example.org', 'example.net', 'test.invalid'];
const STREETS = ['Example Street', 'Sample Avenue', 'Fixture Road', 'Test Lane', 'Mock Boulevard'];
const CITIES = ['Testville', 'Sampleton', 'Fixture City', 'Mockport', 'Exampleburg'];
const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliet', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa'];

export interface SyntheticPerson {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
}

export const synthetic = {
  firstName: (r: Rng) => r.pick(FIRST),
  lastName: (r: Rng) => r.pick(LAST),
  /** Always on a reserved domain such as example.com; never deliverable. */
  email(r: Rng, local?: string) {
    const name = local ?? `${r.pick(FIRST)}.${r.pick(LAST)}${r.int(1, 999)}`;
    return `${name.toLowerCase().replace(/[^a-z0-9.+-]/g, '')}@${r.pick(DOMAINS)}`;
  },
  /** North American fictional range +1-XXX-555-0100..0199. */
  phone: (r: Rng) => `+1-${r.int(201, 989)}-555-01${String(r.int(0, 99)).padStart(2, '0')}`,
  person(r: Rng): SyntheticPerson {
    const firstName = r.pick(FIRST);
    const lastName = r.pick(LAST);
    return { firstName, lastName, fullName: `${firstName} ${lastName}`, email: synthetic.email(r, `${firstName}.${lastName}${r.int(1, 999)}`), phone: synthetic.phone(r) };
  },
  address: (r: Rng) => ({ street: `${r.int(1, 999)} ${r.pick(STREETS)}`, city: r.pick(CITIES), postalCode: `0${r.int(1000, 9999)}`, country: 'Testland' }),
  /** Documentation-only IPv4 ranges (RFC 5737). */
  ipv4: (r: Rng) => `${r.pick(['192.0.2', '198.51.100', '203.0.113'])}.${r.int(1, 254)}`,
  word: (r: Rng) => r.pick(WORDS),
  words: (r: Rng, n: number) => Array.from({ length: n }, () => r.pick(WORDS)).join(' '),
  sentence(r: Rng, n = 6) {
    const s = synthetic.words(r, n);
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  },
};

export const DEFAULT_EPOCH = Date.UTC(2020, 0, 1);

/** Deterministic dates computed in UTC from a fixed epoch; never reads the system clock or timezone. */
export function dates(r: Rng, epoch: number | Date = DEFAULT_EPOCH) {
  const base = typeof epoch === 'number' ? epoch : epoch.getTime();
  if (!Number.isFinite(base)) throw new RangeError('invalid epoch');
  const DAY = 86_400_000;
  return {
    /** A Date within `days` after the epoch (whole seconds). */
    soon: (days = 30) => new Date(base + r.int(0, days * 86_400) * 1000),
    recent: (days = 30) => new Date(base - r.int(0, days * 86_400) * 1000),
    between(from: Date | string, to: Date | string) {
      const a = new Date(from).getTime();
      const b = new Date(to).getTime();
      if (!(b >= a)) throw new RangeError('invalid date range');
      return new Date(a + r.int(0, Math.floor((b - a) / 1000)) * 1000);
    },
    /** YYYY-MM-DD in UTC. */
    isoDate: (days = 365) => new Date(base + r.int(0, days) * DAY).toISOString().slice(0, 10),
  };
}
