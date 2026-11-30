import { dates, synthetic, DEFAULT_EPOCH } from './data.js';
import { createRng, type Rng } from './rng.js';

export type DeepPartial<T> = T extends readonly (infer U)[] ? readonly U[] : T extends Date ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

export interface BuildContext {
  rng: Rng;
  /** 1-based position within the current build/buildList call. */
  sequence: number;
  seed: string;
  synthetic: typeof synthetic;
  dates: ReturnType<typeof dates>;
  /** Deterministic id: `${prefix}_${sequence}` padded, independent of rng consumption. */
  id(prefix?: string): string;
}

export interface BuildOptions {
  seed?: string | number;
  epoch?: number | Date;
}

export interface Builder<T> {
  build(overrides?: DeepPartial<T>, options?: BuildOptions): T;
  buildList(count: number, overrides?: DeepPartial<T> | ((index: number) => DeepPartial<T>), options?: BuildOptions): T[];
  /** New builder whose defaults are this builder's output merged with `overrides`. */
  extend(overrides: DeepPartial<T> | ((ctx: BuildContext) => DeepPartial<T>)): Builder<T>;
}

const isPlain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;

/** Deep clone of plain data (objects, arrays, Dates); other instances are kept by reference. */
export function cloneData<T>(v: T): T {
  if (Array.isArray(v)) return v.map(cloneData) as T;
  if (v instanceof Date) return new Date(v.getTime()) as T;
  if (isPlain(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cloneData(x)])) as T;
  return v;
}

/** Recursive merge for plain objects; arrays and other values in `overrides` replace. Never mutates inputs. */
export function mergeData<T>(base: T, overrides: unknown): T {
  if (overrides === undefined) return cloneData(base);
  if (isPlain(base) && isPlain(overrides)) {
    const out: Record<string, unknown> = cloneData(base) as Record<string, unknown>;
    for (const [k, v] of Object.entries(overrides)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = k in out ? mergeData(out[k], v) : cloneData(v);
    }
    return out as T;
  }
  return cloneData(overrides as T);
}

export const DEFAULT_SEED = 'deterministic-test-fixtures';

/**
 * Define a builder. The factory is called on every build so nested objects are never shared.
 * Each item gets an rng forked from (seed, name, index): adding fields to one builder does not change others.
 */
export function defineBuilder<T>(name: string, factory: (ctx: BuildContext) => T): Builder<T> {
  const make = (index: number, options: BuildOptions = {}): T => {
    const seed = String(options.seed ?? DEFAULT_SEED);
    const rng = createRng(`${seed}/${name}/${index}`);
    const ctx: BuildContext = {
      rng,
      sequence: index,
      seed,
      synthetic,
      dates: dates(rng.fork('dates'), options.epoch ?? DEFAULT_EPOCH),
      id: (prefix = name) => `${prefix}_${String(index).padStart(4, '0')}`,
    };
    return factory(ctx);
  };
  const builder = (base: (i: number, o?: BuildOptions) => T): Builder<T> => ({
    build: (overrides, options) => mergeData(base(1, options), overrides),
    buildList(count, overrides, options) {
      if (!Number.isInteger(count) || count < 0) throw new RangeError('count must be a non-negative integer');
      return Array.from({ length: count }, (_, i) => mergeData(base(i + 1, options), typeof overrides === 'function' ? (overrides as (index: number) => DeepPartial<T>)(i) : overrides));
    },
    extend(ext) {
      return builder((i, o) => {
        const value = base(i, o);
        if (typeof ext !== 'function') return mergeData(value, ext);
        const seed = String(o?.seed ?? DEFAULT_SEED);
        const rng = createRng(`${seed}/${name}/${i}/extend`);
        return mergeData(value, (ext as (ctx: BuildContext) => DeepPartial<T>)({ rng, sequence: i, seed, synthetic, dates: dates(rng, o?.epoch ?? DEFAULT_EPOCH), id: (p = name) => `${p}_${String(i).padStart(4, '0')}` }));
      });
    },
  });
  return builder(make);
}
