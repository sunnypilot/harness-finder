import assert from 'node:assert';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const connectorData = require('../src/data/connector-groups.json');

// Mirror of resolveHarness.ts logic (avoids TS import)
function resolveHarness(selections) {
  const group = connectorData.groups.find((g) => g.id === selections.connectorGroup);
  if (!group) return null;

  const baseLetter = selections.connectorLetter;

  if (!group.hdaDependent) {
    if (baseLetter) {
      return group.connectors.find((c) => c.letter === baseLetter) || group.connectors[0];
    }
    return group.connectors.find((c) => c.exists) || group.connectors[0];
  }

  const isHDA2 = selections.hdaLevel === 'HDA2';
  if (!isHDA2) {
    if (baseLetter) {
      return group.connectors.find((c) => c.letter === baseLetter) || group.connectors[0];
    }
    return group.connectors.find((c) => c.hda2 === false) || group.connectors[0];
  }

  if (baseLetter) {
    const baseIndex = group.connectors.findIndex((c) => c.letter === baseLetter);
    if (baseIndex >= 0) {
      const paired = group.connectors.find((c) =>
        c.hda2 === true && c.substituteFor === baseLetter
      );
      if (paired) return paired;
      const next = group.connectors[baseIndex + 1];
      if (next && next.hda2 === true) return next;
    }
  }

  return group.connectors.find((c) => c.hda2 === true) || group.connectors[0];
}

// Group 1: Blue, M/S
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'non-HDA2', connectorColor: 'blue' }).letter, 'M');
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'HDA2', connectorColor: 'blue' }).letter, 'S');
assert.strictEqual(resolveHarness({ connectorGroup: 1, connectorLetter: 'M', hdaLevel: 'HDA2', connectorColor: 'blue' }).exists, false);

// Group 2: Black, A/R and N/T
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'A', hdaLevel: 'non-HDA2', connectorColor: 'black' }).letter, 'A');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'A', hdaLevel: 'HDA2', connectorColor: 'black' }).letter, 'R');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'non-HDA2', connectorColor: 'black' }).letter, 'N');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'HDA2', connectorColor: 'black' }).letter, 'T');
assert.strictEqual(resolveHarness({ connectorGroup: 2, connectorLetter: 'N', hdaLevel: 'HDA2', connectorColor: 'black' }).exists, false);

// Group 3: White, K/Q and O (O has no HDA2 pair)
assert.strictEqual(resolveHarness({ connectorGroup: 3, connectorLetter: 'K', hdaLevel: 'HDA2', connectorColor: 'white' }).letter, 'Q');
assert.strictEqual(resolveHarness({ connectorGroup: 3, connectorLetter: 'O', hdaLevel: 'non-HDA2', connectorColor: 'white' }).letter, 'O');

// Group 4: Gray, L/P
assert.strictEqual(resolveHarness({ connectorGroup: 4, connectorLetter: 'L', hdaLevel: 'HDA2', connectorColor: 'gray' }).letter, 'P');

// Group 5: Universal (not HDA-dependent)
assert.strictEqual(resolveHarness({ connectorGroup: 5, connectorLetter: 'B', hdaLevel: null, connectorColor: 'white' }).letter, 'B');

// Invalid group
assert.strictEqual(resolveHarness({ connectorGroup: 999, connectorLetter: null, hdaLevel: null, connectorColor: null }), null);

console.log('All tests passed');
