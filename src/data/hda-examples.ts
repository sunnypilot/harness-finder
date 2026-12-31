import snapshot from './opendbc-vehicles.json' with { type: 'json' };
import routeCounts from './community-routes.json' with { type: 'json' };
import { feedNames, fetchDefinitions, listDate, sourceUrl, type Definitions } from './opendbc.ts';

export type Example = { years: string; model: string; url: string; routes: number; region?: string };
export type Catalog = {
  updated: string;
  examples: Record<string, Example[]>;
  /** Cars wired like the HDA2 `letter` in one region, whatever their HDA level. Keyed by the base letter. */
  marketNotes: Record<string, { note: string; url: string; letter: string; region: string; model: string; years: string }>;
};

const { updated, ...definitions } = snapshot;
const saved = definitions as Definitions;
const routes: Record<string, number> = routeCounts;
const lfa2 = 'https://community.sunnypilot.ai/t/support-for-newer-vehicles-equipped-with-angle-steering-lfa2/22';

// Newer years confirmed in StarPilot (Elantra Hybrid) and the forum guide (Palisade and Telluride).
const extendedYears: Record<string, string> = {
  'Hyundai Elantra Hybrid 2024-25': '2024–26',
  'Hyundai Palisade (with HDA II) 2023-24': '2023–25',
  'Kia Telluride (with HDA II) 2023-24': '2023–25',
};
// The redesigned Palisade, confirmed by owners. Remove these once openDBC lists it.
const palisade2026 = [
  { letter: 'N', model: 'Hyundai Palisade Hybrid (LFA2)', url: 'https://community.sunnypilot.ai/t/2026-palisade-hybrid-sel-premium-lane-centering-works/6036' },
  { letter: 'T', model: 'Hyundai Palisade Hybrid (LFA2)', url: 'https://github.com/sunnypilot/opendbc/pull/472' },
  { letter: 'T', model: 'Hyundai Palisade (LFA2)', url: 'https://community.sunnypilot.ai/t/2026-palisade-calligraphy-gas-lx3-hda2-lateral-working/7123' },
];

function endYear(years: string) {
  return Number(years.slice(-2));
}

// The snapshot affects display order only. The wire pattern defines which layouts can be compared.
export function buildCatalog(files: Definitions, updated: string): Catalog {
  const examples: Catalog['examples'] = {};
  const marketNotes: Catalog['marketNotes'] = {};
  const seen = new Set<string>();
  for (const feed of feedNames) {
    for (const [name, letter, line] of files[feed]) {
      if (seen.has(name)) continue;
      seen.add(name);
      const parts = name.match(/^(.+?)(?: \(([^)]+)\))? (20\d\d(?:-\d\d)?)$/);
      if (!parts) continue;
      const [, rawModel, qualifier = '', range] = parts;
      const years = extendedYears[name] ?? range.replace('-', '–');
      const url = sourceUrl(feed, line);
      const model = rawModel.replace('Ioniq', 'IONIQ').replace('AZERA', 'Azera');
      const region = qualifier.match(/(?:^|, )([^,]+) only$/i)?.[1];

      // Market-specific exceptions must not appear as general HDA2 examples.
      if (region && ((model === 'Hyundai IONIQ 5' && letter === 'Q') || (model === 'Kia EV6' && letter === 'P'))) {
        marketNotes[letter === 'Q' ? 'K' : 'L'] ??= {
          note: `In ${region}, the ${years} ${model} uses ${letter} regardless of HDA level.`, url, letter, region, model, years,
        };
        continue;
      }
      if (region && letter === 'S' && qualifier.includes('without HDA II')) {
        marketNotes.M ??= { note: `Some ${years} ${model} models in the ${region} use S wiring even without HDA2. S has the same plug as M.`, url, letter, region, model, years };
        continue;
      }

      // Keep trim, LFA2 and market restrictions. The comparison already labels HDA level.
      const detail = qualifier.split(/\s*[,&]\s*/).filter(part => !/^with(?:out)? HDA II$/.test(part)).join(', ');
      const row = {
        years, model: detail ? `${model} (${detail})` : model, url, routes: routes[name] ?? 0, region,
      };

      // openDBC lists the adapter sold by comma. The installation guide specifies S routing.
      let layout = letter;
      if (letter === 'M' && model === 'Hyundai IONIQ 9') {
        if (range !== '2025-26' || !qualifier.includes('with HDA II')) continue;
        layout = 'S';
        row.model = model + ' (M with swap)';
        row.url = lfa2;
      }
      const group = examples[layout] ??= [];
      // Prefer sunnypilot master for overlapping years. Keep distinct trims and noncontiguous years.
      const covered = group.some(other => other.model === row.model && other.years.slice(0, 4) <= years.slice(0, 4)
        && endYear(other.years) >= endYear(years));
      if (!covered) group.push(row);
    }
  }
  for (const { letter, model, url } of palisade2026) {
    (examples[letter] ??= []).push({ years: '2026', model, url, routes: 0 });
  }
  for (const group of Object.values(examples)) {
    group.sort((a, b) => endYear(b.years) - endYear(a.years) || b.years.localeCompare(a.years));
  }
  return { updated, examples, marketNotes };
}

export const savedCatalog = buildCatalog(saved, updated);

export async function refreshCatalog() {
  const files = { ...saved };
  const loaded = await Promise.all(feedNames.map(async feed => {
    try {
      files[feed] = await fetchDefinitions(feed);
      return true;
    } catch {
      // Offline, a removed branch or a schema change affects only that source.
      return false;
    }
  }));
  // The list is only as new as its oldest source.
  return buildCatalog(files, loaded.every(Boolean) ? listDate() : updated);
}
