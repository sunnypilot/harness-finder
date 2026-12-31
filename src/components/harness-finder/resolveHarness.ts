import connectorData from '../../data/connector-groups.json' with { type: 'json' };
import type { ConnectorColor, State } from './types';

type Answers = Pick<State, 'selections'>;
type Group = typeof connectorData.groups[0];

// A group's plugs in a color, or in all of them. A red plug is the black one in another color.
export function housingsFor(group: Group, color: ConnectorColor) {
  return group.colors.filter((c) => !color || color === 'other' || c === color)
    .map((c) => c === 'red' ? 'compact-red' : group.housing);
}

// Red plugs have only been found on cars listed under A.
export const comesInRed = (letter: string) => letter === 'A';

// The wire patterns to choose from. HDA2 variants share their base pattern.
export function wiringOptions(group: Group, housing: string | null) {
  return group.connectors.filter((c) => !c.hda2 && (housing !== 'compact-red' || comesInRed(c.letter)));
}

// The matched wire pattern and, where the HDA level matters, its HDA2 counterpart.
export function getHarnessOptions({ selections }: Answers) {
  const { connectorGroup, connectorHousing, connectorColor, connectorLetter } = selections;
  const group = connectorData.groups.find((g) => g.id === connectorGroup);
  if (!group || !connectorColor || !connectorHousing) return null;
  if (!housingsFor(group, connectorColor).includes(connectorHousing)) return null;

  const base = wiringOptions(group, connectorHousing).find((c) => c.letter === connectorLetter);
  if (!base) return null;

  // A housing can hold several wire patterns, so the pairing is by letter.
  const hda2 = group.connectors.find((c) => c.hda2 && c.pairedWith === base.letter);
  // Sharing a housing doesn't establish that the base adapter can be converted.
  const canSwap = !!hda2 && 'canSwapPairs' in hda2 && hda2.canSwapPairs === true
    && (hda2.exists || hda2.substituteFor === base.letter);
  return { group, housing: connectorHousing, base, hda2, canSwap };
}

// The harness for a definite HDA answer. “Not sure” returns null and is compared separately.
export function resolveHarness(answers: Answers) {
  const options = getHarnessOptions(answers);
  if (!options) return null;
  const { hdaLevel } = answers.selections;
  if (!options.group.hdaDependent || hdaLevel === 'non-HDA2') return options.base;
  if (hdaLevel !== 'HDA2') return null;
  // No HDA2 car is listed with this wire pattern. The base adapter still fits.
  if (!options.hda2) return options.base;
  return options.hda2.exists || options.canSwap ? options.hda2 : null;
}
