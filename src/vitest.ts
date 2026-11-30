import { expect } from 'vitest';
import { createRng, type Rng } from './rng.js';
import { resolveSeed } from './snapshot.js';

/** Per-test seed: `${FIXTURE_SEED or base}/${current test name}`. Stable when other tests are added or reordered. */
export function testSeed(base?: string | number): string {
  return `${resolveSeed(base)}/${expect.getState().currentTestName ?? 'unknown'}`;
}

export function testRng(base?: string | number): Rng {
  return createRng(testSeed(base));
}
