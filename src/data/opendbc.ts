// Only public Hyundai CarDocs declarations are read. Never import or run upstream Python.
const feeds = {
  sunny: 'sunnypilot/opendbc/master',
  comma: 'commaai/opendbc/master',
  angle: 'sunnypilot/opendbc/hkg-angle-steering-2025',
  ccnc: 'sunnypilot/opendbc/ccnc-port',
  elantra: 'sunnypilot/opendbc/elantra-2024-port',
  palisadeHda2: 'sunnypilot/opendbc/palisade-2023-port-1-new',
  palisade: 'sunnypilot/opendbc/palisade-2023-port-2-new',
} as const;

type Feed = keyof typeof feeds;

// Branches that each add a few cars. The rest of their list is an old copy, so only those cars are read.
// Their guides say which software to install.
const palisadePort = {
  cars: /^(?:Hyundai Palisade|Kia Telluride) .*\b202[3-9]/,
  guide: 'https://community.sunnypilot.ai/t/2023-2025-hyundai-palisade-kia-telluride/444',
};
const ports: Partial<Record<Feed, { cars: RegExp; guide: string }>> = {
  elantra: {
    cars: /^Hyundai (?:Elantra|i30) .*\b202[4-9]/,
    guide: 'https://community.sunnypilot.ai/t/elantra-2024-25-port/3003',
  },
  palisadeHda2: palisadePort,
  palisade: palisadePort,
};

export const feedNames = Object.keys(feeds) as Feed[];
export type Definition = [name: string, letter: string, line: number];
export type Definitions = Record<Feed, Definition[]>;
const path = 'opendbc/car/hyundai/values.py';

export function listDate(date = new Date()) {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function sourceUrl(feed: Feed, line: number) {
  return ports[feed]?.guide
    ?? 'https://github.com/' + feeds[feed].replace('/opendbc/', '/opendbc/blob/') + '/' + path + '#L' + line;
}

export function parseDefinitions(text: string): Definition[] {
  const records: Definition[] = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*\[?Hyundai(?:NonScc)?CarDocs\s*\(/.test(lines[i])) continue;
    // Match one literal declaration at a time, including wrapped car_parts arguments.
    let call = lines[i].split('#', 1)[0];
    const start = i;
    while (!call.includes('CarHarness.') && i + 1 < lines.length && i - start < 8) {
      if (/CarDocs\s*\(/.test(lines[i + 1])) break;
      call += ' ' + lines[++i].split('#', 1)[0].trim();
    }
    const name = call.match(/CarDocs\s*\(\s*["']((?:Hyundai|Kia|Genesis) [^"']{1,120} 20\d{2}(?:[-–](?:20)?\d{2})?)["']\s*,/);
    const harness = call.match(/car_parts\s*=\s*CarParts(?:\.common)?\(\s*\[\s*(?:Device\.\w+\s*,\s*)?CarHarness\.hyundai_([a-t])\s*\]\s*\)/);
    if (!name || !harness) {
      throw new Error('Unrecognized Hyundai CarDocs at line ' + (start + 1));
    }
    records.push([name[1].replace(/[-–](?:20)?(\d\d)$/, '-$1'), harness[1].toUpperCase(), start + 1]);
  }
  return records;
}

export async function fetchDefinitions(feed: Feed): Promise<Definition[]> {
  const response = await fetch('https://raw.githubusercontent.com/' + feeds[feed] + '/' + path, {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('openDBC HTTP ' + response.status);
  const text = await response.text();
  const records = parseDefinitions(text);
  // Each feed contains the full HKG catalogue, currently over 100 rows.
  if (records.length < 80 || new Set(records.map(row => row[1])).size < 16) {
    throw new Error('Incomplete openDBC definitions');
  }
  const port = ports[feed];
  if (!port) return records;
  const added = records.filter(([name]) => port.cars.test(name));
  if (!added.length) throw new Error('No ' + feed + ' cars in openDBC definitions');
  return added;
}
