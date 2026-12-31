import { writeFile } from 'node:fs/promises';
import { feedNames, fetchDefinitions, listDate } from '../src/data/opendbc.ts';

// Only replace the offline data after every source has validated.
const files = await Promise.all(feedNames.map(async feed => {
  const rows = await fetchDefinitions(feed);
  console.log(feed, rows.length);
  return '  "' + feed + '": [\n    ' + rows.map(row => JSON.stringify(row)).join(',\n    ') + '\n  ]';
}));
await writeFile(new URL('../src/data/opendbc-vehicles.json', import.meta.url), '{\n  "updated": "' + listDate() + '",\n' + files.join(',\n') + '\n}\n');
