import connectorData from '../../data/connector-groups.json';
import type { State } from './types';

export function resolveHarness(state: State) {
  const group = connectorData.groups.find((g) => g.id === state.selections.connectorGroup);
  if (!group) return null;

  const baseLetter = state.selections.connectorLetter;

  if (!group.hdaDependent) {
    if (baseLetter) {
      return group.connectors.find((c) => c.letter === baseLetter) || group.connectors[0];
    }
    return group.connectors.find((c) => c.exists) || group.connectors[0];
  }

  const isHDA2 = state.selections.hdaLevel === 'HDA2';
  if (!isHDA2) {
    if (baseLetter) {
      return group.connectors.find((c) => c.letter === baseLetter) || group.connectors[0];
    }
    return group.connectors.find((c) => c.hda2 === false) || group.connectors[0];
  }

  // HDA2 selected: find the HDA2 variant paired with the selected base letter
  if (baseLetter) {
    const baseIndex = group.connectors.findIndex((c) => c.letter === baseLetter);
    if (baseIndex >= 0) {
      // HDA2 variant is the next connector, or one that has substituteFor === baseLetter
      const paired = group.connectors.find((c) =>
        c.hda2 === true && c.substituteFor === baseLetter
      );
      if (paired) return paired;
      // Adjacent pair: the connector right after the base
      const next = group.connectors[baseIndex + 1];
      if (next && next.hda2 === true) return next;
    }
  }

  // Fallback: first HDA2 connector in group
  return group.connectors.find((c) => c.hda2 === true) || group.connectors[0];
}
