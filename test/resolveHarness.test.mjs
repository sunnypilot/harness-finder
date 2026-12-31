import assert from 'node:assert';
import connectorData from '../src/data/connector-groups.json' with { type: 'json' };
import { getHarnessOptions, housingsFor, resolveHarness as resolve } from '../src/components/harness-finder/resolveHarness.ts';
import { savedCatalog } from '../src/data/hda-examples.ts';

// Without a named plug, use the group's first one in that color.
function pick(selections) {
  const group = connectorData.groups.find(({ id }) => id === selections.connectorGroup);
  return { connectorHousing: group ? housingsFor(group, selections.connectorColor)[0] ?? null : null, ...selections };
}
function resolveHarness(selections) {
  return resolve({ selections: pick(selections) });
}

// Group 1: Blue, M/S
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'non-HDA2', connectorColor: 'blue' }).letter, 'M');
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'HDA2', connectorColor: 'blue' }).letter, 'S');
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'HDA2', connectorColor: 'blue' }).exists, false);

// Group 2: Black, A/R and N/T. Red, A/R only.
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'A', hdaLevel: 'non-HDA2', connectorColor: 'black' }).letter, 'A');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'A', hdaLevel: 'HDA2', connectorColor: 'black' }).letter, 'R');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'non-HDA2', connectorColor: 'black' }).letter, 'N');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'HDA2', connectorColor: 'black' }).letter, 'T');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'HDA2', connectorColor: 'black' }).exists, false);

const red = { connectorGroup: 2, connectorLetter: 'A', connectorColor: 'red', hdaLevel: 'HDA2' };
assert.strictEqual(resolveHarness({ ...red, hdaLevel: 'non-HDA2' }).letter, 'A');
assert.strictEqual(resolveHarness(red).letter, 'R');
assert.strictEqual(resolveHarness({ ...red, connectorLetter: 'N' }), null);
assert.strictEqual(resolveHarness({ ...red, connectorGroup: 6 }), null);
// “Show all colors” offers both plugs, and the picked one decides the wire patterns.
const either = { ...red, connectorColor: 'other' };
assert.deepStrictEqual(housingsFor(connectorData.groups.find(({ id }) => id === 2), 'other'), ['compact-black', 'compact-red']);
assert.strictEqual(resolveHarness({ ...either, connectorHousing: 'compact-red' }).letter, 'R');
assert.strictEqual(resolveHarness({ ...either, connectorHousing: 'compact-red', connectorLetter: 'N' }), null);
assert.strictEqual(resolveHarness({ ...either, connectorHousing: 'compact-black', connectorLetter: 'N' }).letter, 'T');
assert.strictEqual(resolveHarness({ ...either, connectorHousing: 'compact-white' }), null);

// Group 3: White, K/Q and O. No HDA2 car is listed with O wiring, so both answers buy O.
assert.strictEqual(resolveHarness({ connectorGroup: 3, connectorLetter: 'K', hdaLevel: 'HDA2', connectorColor: 'white' }).letter, 'Q');
for (const hdaLevel of ['non-HDA2', 'HDA2']) {
  assert.strictEqual(resolveHarness({ connectorGroup: 3, connectorLetter: 'O', hdaLevel, connectorColor: 'white' }).letter, 'O');
}

// Group 4: Gray, L/P
assert.strictEqual(resolveHarness({ connectorGroup: 4, connectorLetter: 'L', hdaLevel: 'HDA2', connectorColor: 'gray' }).letter, 'P');

// Group 5: Universal (not HDA-dependent)
assert.strictEqual(resolveHarness({ connectorGroup: 5, connectorLetter: 'B', hdaLevel: null, connectorColor: 'white' }).letter, 'B');

// A mismatch must never fall back to the first harness in the group.
const white = { connectorColor: 'white', connectorGroup: 3, connectorLetter: 'K', hdaLevel: 'HDA2' };
for (const invalid of [
  { connectorLetter: null }, { connectorLetter: 'none' }, { connectorLetter: 'N' },
  { connectorLetter: 'Q' }, { connectorColor: 'blue' }, { connectorColor: null },
  { hdaLevel: null }, { connectorGroup: 5 },
]) {
  assert.strictEqual(resolveHarness({ ...white, ...invalid }), null);
}
assert.strictEqual(resolveHarness({ ...white, connectorColor: 'other' }).letter, 'Q');
assert.strictEqual(resolveHarness({ connectorColor: 'white', connectorGroup: 5, connectorLetter: 'none' }), null);

assert.strictEqual(resolveHarness({ connectorGroup: 999, connectorLetter: null, hdaLevel: null, connectorColor: null }), null);

// A comparison must only include the variant paired to the selected wiring.
for (const [connectorGroup, connectorLetter, variant] of [
  [1, 'M', 'S'], [2, 'A', 'R'], [2, 'N', 'T'], [3, 'K', 'Q'], [3, 'O', undefined], [4, 'L', 'P'],
]) {
  const selections = { connectorGroup, connectorColor: 'other', connectorLetter, hdaLevel: 'unsure' };
  assert.strictEqual(resolveHarness(selections), null);
  const { base, hda2, canSwap } = getHarnessOptions({ selections: pick(selections) });
  assert.strictEqual(base.letter, connectorLetter);
  assert.strictEqual(hda2?.letter, variant);
  assert.strictEqual(canSwap, Boolean(variant));
  for (const candidate of [base, hda2].filter(Boolean)) {
    assert.ok(savedCatalog.examples[candidate.letter]?.length);
    if (!candidate.exists) assert.strictEqual(candidate.substituteFor, connectorLetter);
  }
}
assert.strictEqual(getHarnessOptions({ selections: pick({ ...white, connectorLetter: 'N', hdaLevel: 'unsure' }) }), null);

console.log('All tests passed');
