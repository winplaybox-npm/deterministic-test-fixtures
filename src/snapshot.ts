/** JSON with sorted keys and ISO dates: byte-for-byte stable across runtimes for snapshot files. */
export function stableStringify(value: unknown, indent = 2): string {
  const norm = (v: unknown, seen: Set<unknown>): unknown => {
    if (v instanceof Date) return v.toISOString();
    if (typeof v === 'bigint') return `${v}n`;
    if (typeof v === 'number' && !Number.isFinite(v)) return String(v);
    if (typeof v !== 'object' || v === null) return v;
    if (seen.has(v)) throw new TypeError('cannot serialize circular fixture');
    seen.add(v);
    const out = Array.isArray(v) ? v.map((x) => norm(x, seen)) : Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm((v as Record<string, unknown>)[k], seen)]));
    seen.delete(v);
    return out;
  };
  return JSON.stringify(norm(value, new Set()), null, indent);
}

/** Seed from an env var (default FIXTURE_SEED) or the fallback; print it on failure to reproduce. */
export function resolveSeed(fallback: string | number = 'deterministic-test-fixtures', envVar = 'FIXTURE_SEED'): string {
  const fromEnv = typeof process !== 'undefined' ? process.env?.[envVar] : undefined;
  return fromEnv && fromEnv.length > 0 ? fromEnv : String(fallback);
}

/** Runs `fn`; if it throws, the error message is annotated with the seed and how to rerun. */
export async function withSeed<R>(seed: string, fn: (seed: string) => R | Promise<R>, envVar = 'FIXTURE_SEED'): Promise<R> {
  try {
    return await fn(seed);
  } catch (e) {
    if (e instanceof Error) e.message += `\n[fixtures] seed: ${seed} (reproduce with ${envVar}=${JSON.stringify(seed)})`;
    throw e;
  }
}
