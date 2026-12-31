import assert from 'node:assert/strict';
import connectorData from '../src/data/connector-groups.json' with { type: 'json' };
import { savedCatalog, refreshCatalog, buildCatalog } from '../src/data/hda-examples.ts';
import { fetchDefinitions, listDate, parseDefinitions } from '../src/data/opendbc.ts';
import { compareVehicles } from '../src/components/harness-finder/compareVehicles.ts';
import { getHarnessOptions } from '../src/components/harness-finder/resolveHarness.ts';

const sample = `
  # HyundaiCarDocs("Hyundai Ignore 2029", car_parts=CarParts.common([CarHarness.hyundai_r])),
  [HyundaiCarDocs("Kia Carnival (without HDA II) 2025-27", "All",
                  car_parts=CarParts.common([CarHarness.hyundai_k])),
   HyundaiNonSccCarDocs("Hyundai Elantra Non-SCC 2022", car_parts=CarParts.common([CarHarness.hyundai_k]))]
`;
const sunny = parseDefinitions(sample);
assert.deepEqual(sunny, [['Kia Carnival (without HDA II) 2025-27', 'K', 3], ['Hyundai Elantra Non-SCC 2022', 'K', 5]]);
assert.deepEqual(parseDefinitions(sample.replaceAll('CarDocs(', 'CarDocs (')), sunny);
assert.throws(() => parseDefinitions(sample.replace('hyundai_k', 'hyundai_unknown')));
assert.deepEqual(parseDefinitions(sample.replace('CarParts.common([', 'CarParts([Device.threex_angled_mount, ')), sunny);
// An entry without a readable harness must never take the next one’s.
for (const text of [sample, sample.replaceAll('CarDocs(', 'CarDocs (')]) {
  assert.throws(() => parseDefinitions(text.replace('car_parts=CarParts.common([CarHarness.hyundai_k])', 'car_parts=None')));
}

const merged = buildCatalog({
  sunny,
  comma: [['Kia Carnival (without HDA II) 2025-26', 'K', 15], ['Kia Rio 2024', 'A', 42]],
  angle: [['Kia Carnival (with HDA II) 2028', 'Q', 16]],
  ccnc: [],
  elantra: [['Hyundai Elantra 2024-25', 'K', 234]],
  palisadeHda2: [['Hyundai Palisade (with HDA II) 2023-24', 'R', 311]],
  palisade: [['Kia Rio 2024', 'B', 9]],
}, '01/02/2027');
assert.equal(merged.updated, '01/02/2027');
assert.equal(merged.examples.K.length, 3);
assert.match(merged.examples.K.find(row => row.model === 'Hyundai Elantra').url, /community\.sunnypilot\.ai.*elantra/);
assert.equal(merged.examples.R[0].years, '2023–25'); // Per the port’s guide.
assert.ok(!merged.examples.B); // An earlier source already lists the Rio.
assert.equal(merged.examples.K[0].years, '2025–27');
assert.match(merged.examples.K[0].url, /sunnypilot\/opendbc\/blob\/master.*#L3$/);
assert.match(merged.examples.A[0].url, /commaai\/opendbc/);
assert.equal(merged.examples.Q[0].years, '2028');
assert.match(merged.examples.Q[0].url, /hkg-angle-steering/);

const { examples, marketNotes } = savedCatalog;
assert.equal(Object.keys(examples).sort().join(''), 'ABCDEFGHIJKLMNOPQRST');
assert.ok(examples.A.some(r => r.model === 'Kia K4' && r.years === '2025–26' && r.url.includes('sunnypilot')));
assert.ok(examples.N.some(r => r.model === 'Hyundai Tucson Plug-in Hybrid' && r.years === '2025–26'));
assert.ok(examples.R.some(r => r.model === 'Kia K4' && r.url.includes('ccnc-port')));
assert.ok(examples.T.some(r => r.model.includes('Kia Sportage Hybrid') && r.years === '2027'));
assert.ok(examples.S.some(r => r.model.includes('IONIQ 9') && r.model.includes('M with swap')));
assert.ok(!examples.M.some(r => r.model.includes('IONIQ 9')));
assert.ok(!examples.S.some(r => r.model.includes('Sorento')));
assert.match(marketNotes.M.note, /Middle East/);
assert.match(marketNotes.K.note, /Southeast Asia and Europe/);
assert.match(marketNotes.L.note, /Southeast Asia/);

function optionsFor(connectorGroup, connectorLetter) {
  const { housing } = connectorData.groups.find(({ id }) => id === connectorGroup);
  return getHarnessOptions({ selections: { connectorGroup, connectorHousing: housing, connectorLetter, connectorColor: 'other' } });
}
function compare(connectorGroup, connectorLetter, query = '') {
  const options = optionsFor(connectorGroup, connectorLetter);
  return compareVehicles(options, savedCatalog, query);
}
const defaults = compare(3, 'K');
assert.deepEqual(defaults.primary.slice(0, 3).map(row => row.model), ['Hyundai IONIQ 5', 'Hyundai Elantra', 'Hyundai Custin']);
assert.deepEqual(defaults.secondary.slice(0, 3).map(row => row.routes), [3601, 925, 457]);
assert.equal(defaults.buyLetter, 'K'); // Popularity is only used for ordering.
assert.equal(compare(3, 'K', '  2023  iOnIq5  ').both, true);
assert.equal(compare(3, 'K', '2026 IONIQ 5').buyLetter, 'Q');
assert.equal(compare(3, 'K', 'GV 80').buyLetter, 'Q');
assert.equal(compare(3, 'K', 'G80').noMatch, true);
assert.equal(compare(4, 'L', 'GV80').noMatch, true);
assert.equal(compare(3, 'K', 'Carnival hybrid').marketNote, undefined);
assert.ok(compare(3, 'K', '2024 IONIQ5').marketNote);
assert.equal(compare(3, 'K', 'elan').buyLetter, 'K');
assert.equal(compare(3, 'K', 'IONIQ 9').noMatch, true);
assert.equal(compare(3, 'K', 'IONIQ 9').buyLetter, undefined);
// M, N and O are the only adapters for their wire pattern, so an unlisted car doesn’t change the purchase.
for (const [group, letter] of [[1, 'M'], [2, 'N'], [3, 'O']]) {
  for (const term of ['', 'unlisted']) assert.equal(compare(group, letter, term).buyLetter, letter, letter + term);
  assert.equal(compare(group, letter, '20 sonata').buyLetter, undefined);
}
assert.equal(compare(3, 'O', 'Kona').buyLetter, 'O');
assert.equal(compare(2, 'A', 'unlisted').buyLetter, undefined);
assert.equal(compare(2, 'A', 'kia EV9').buyLetter, 'R');
assert.equal(compare(2, 'A', 'niro ev').both, true);
assert.equal(compare(4, 'L', '2024 G80').buyLetter, 'P');
assert.equal(compare(1, 'M', 'ioniq 9').preferred.letter, 'S');
assert.equal(compare(1, 'M', 'ioniq 9').buyLetter, 'M');
assert.equal(compare(1, 'M', 'Ioniq 5N').preferred.letter, 'S');
assert.equal(compare(2, 'N', '2027 Sportage Hybrid').preferred.letter, 'T');
assert.equal(compare(2, 'N', '2027 Sportage Hybrid').buyLetter, 'N');
assert.equal(compare(2, 'N', '2026 Sportage').preferred.letter, 'N');
assert.equal(compare(2, 'N', 'Tucson Plug-in 2025').primary.length, 1);
assert.equal(compare(2, 'N', 'Tucson PHEV 2025').primary.length, 1);

// Every searchable example should still find itself with the year in any position.
for (const group of connectorData.groups.filter(group => group.hdaDependent)) {
  for (const { letter } of group.connectors.filter(connector => !connector.hda2)) {
    const search = term => compare(group.id, letter, term);
    const { primary, secondary } = search('');
    for (const row of [...primary, ...secondary]) {
      const [make, ...model] = row.model.split(' ');
      for (let year = Number(row.years.slice(0, 4)); year <= 2000 + Number(row.years.slice(-2)); year++) {
        const match = search(year + ' ' + row.model);
        assert.ok([...match.primary, ...match.secondary].includes(row), year + ' ' + row.model);
        assert.deepEqual(search(row.model + ' ' + year), match);
        assert.deepEqual(search([make, year, ...model].join(' ')), match);
        assert.deepEqual(search(`'${year % 100} ${row.model}`), match);
        assert.deepEqual(search(`${row.model} ${year % 100}`), match);
      }
    }
  }
}

for (const [group, letter, year, name, typo, expected] of [
  [3, 'K', '2026', 'Hyundai IONIQ 5', 'Hyndai Ionic5', 'Q'],
  [3, 'K', '2025', 'Genesis GV80', 'Genesiss GV 80', 'Q'],
  [2, 'N', '2024', 'Tucson Hybrid', 'Tuscon Hybird', 'N'],
  [2, 'N', '2027', 'Kia Sportage', 'Kia Sportge', 'T'],
  [4, 'L', '2026', 'Santa Fe Hybrid', 'SantaFe Hybrd', 'L'],
]) {
  const match = compare(group, letter, year + ' ' + name);
  assert.equal(match.preferred.letter, expected);
  for (const term of [name + ' ' + year, year + ' ' + typo, typo + ', ' + year]) {
    assert.deepEqual(compare(group, letter, term), match, term);
  }
}

// Owners type short years, ranges, trims and whatever they call the car.
const listed = result => [...result.primary, ...result.secondary].map(row => row.years + ' ' + row.model);
const sonatas = ['2020–23 Hyundai Sonata', '2020–23 Hyundai Sonata Hybrid'];
for (const term of ['20 sonata', '2020 sonata', '21 Sonata', '2021 sonata', '’22 sonata', 'sonata 23', '20sonata',
  '2020-23 sonata', '2020–2023 Sonata', '2020 sonata limited', 'sonata SEL plus 21', '2021 sonata n line', 'sonata 1.6t 2020',
  '2022 sonata 2.5', '2022 sonata 2.5t', '2022 sonata hda 1', 'MY23 sonata', '2022.5 sonata']) {
  assert.deepEqual(listed(compare(2, 'A', term)), sonatas, term);
}
assert.deepEqual(listed(compare(2, 'A', '2021 sonata hybrid limited')), [sonatas[1]]);
assert.deepEqual(listed(compare(2, 'A', 'sonata 202')), listed(compare(2, 'A', 'sonata'))); // Still typing.
assert.match(listed(compare(2, 'A', 'kona ev 24')).join(), /^2024(?:–\d\d)? Hyundai Kona Electric$/); // openDBC extends this one.
assert.deepEqual(listed(compare(2, 'A', 'niro electric 24')), ['2023–25 Kia Niro EV', '2024–25 Kia Niro EV']);
assert.deepEqual(listed(compare(3, 'K', 'GV80 3.5t sport')), ['2025 Genesis GV80 (3.5T Prestige Trim, LFA2)']);
assert.ok(listed(compare(3, 'K', '22 Elantra N')).includes('2021–23 Hyundai Elantra'));
assert.deepEqual(listed(compare(3, 'K', '2026 ioniq 5 hda 2')), ['2025–27 Hyundai IONIQ 5 PE (LFA2)']);
assert.deepEqual(listed(compare(3, 'K', '2026 carnival non-hybrid')), ['2025–26 Kia Carnival']);
assert.deepEqual(listed(compare(1, 'M', '2023 gv70 3.5l sport prestige')), ['2022–23 Genesis GV70 (3.5T Trim)']);
assert.deepEqual(listed(compare(1, 'M', 'gv80 3.5t')), ['2023 Genesis GV80']); // The matched plug comes first.
assert.equal(compare(3, 'K', '2023 ioniq 5 ev').both, true);

// An ignored word must not turn one car into another.
for (const [group, letter, term] of [
  [4, 'L', '2024 gv70 3.5t'], [4, 'L', '2024 g80 3.5t'], [4, 'L', '2024 electrified g80'], [4, 'L', '2024 santa fe gas'],
  [3, 'K', '2022 gv60 advanced'], [3, 'K', '2026 ioniq 5 n'], [1, 'M', '2026 ioniq 5n'], [3, 'O', 'genesis'],
]) {
  const result = compare(group, letter, term);
  assert.ok(result.noMatch && !result.elsewhere.length, term);
}
for (const term of ['kia rio 2020', 'ioniq 7', '2019 sonata hybrid', 'genesis 80', 'limited', '???']) {
  const result = compare(3, 'K', term);
  assert.ok(result.noMatch && !result.elsewhere.length, term);
}
assert.equal(compare(2, 'A', '2015 palisade').unlistedYear, true);
assert.equal(compare(2, 'A', '2023 unlisted').unlistedYear, false);

// Cars from the branches that aren’t merged yet.
assert.deepEqual(listed(compare(3, 'K', '2024 elantra')), ['2024–26 Hyundai Elantra Hybrid', '2024–25 Hyundai Elantra']);
for (const term of ['25 elantra hybrid', '2026 elantra']) assert.deepEqual(listed(compare(3, 'K', term)), ['2024–26 Hyundai Elantra Hybrid'], term);
for (const [group, base, hda2, model] of [[2, 'A', 'R', 'palisade'], [4, 'L', 'P', 'telluride']]) {
  for (const year of [2023, 2024, 2025]) {
    const term = year + ' ' + model;
    assert.equal(compare(group, base, term).both, true, term);
    assert.equal(compare(group, base, term + ' hda2').buyLetter, hda2, term);
    assert.equal(compare(group, base, term + ' no hda2').buyLetter, base, term);
  }
  assert.ok(compare(group, base, '2022 ' + model).elsewhere.every(other => other.letter === 'H'));
}

// The 2026 Palisade is a new generation, so it doesn’t share the older harnesses. Kia skipped the 2026 Telluride.
assert.equal(compare(2, 'N', '2026 palisade').both, true);
assert.equal(compare(2, 'N', '2026 palisade hda2').preferred.letter, 'T');
assert.equal(compare(2, 'N', '2026 palisade hybrid no hda2').preferred.letter, 'N');
for (const term of ['2026 palisade', '2026 palisade hda2']) assert.equal(compare(2, 'N', term).buyLetter, 'N', term);
assert.deepEqual(compare(2, 'A', '2026 palisade').elsewhere.map(({ letter }) => letter), ['N', 'T']);
for (const term of ['2026 telluride', '2027 telluride', '2027 elantra']) assert.equal(compare(2, 'A', term).unlistedYear, true, term);

// A car on another harness is pointed out, never recommended.
const other = (group, letter, term) => {
  const result = compare(group, letter, term);
  assert.ok(result.noMatch && !result.buyLetter && !result.preferred, term);
  return result.elsewhere.map(({ letter, samePlug }) => letter + (samePlug ? ' same plug' : ''));
};
assert.deepEqual(other(3, 'K', '20 sonata'), ['A']);
assert.deepEqual(other(3, 'K', '2024 sorento 2.5t'), ['A']);
assert.deepEqual(other(3, 'K', 'elantra gt'), ['E']);
assert.deepEqual(other(2, 'N', '20 sonata'), ['A same plug']);
assert.deepEqual(other(2, 'N', 'sonata'), ['A same plug', 'E']);
assert.deepEqual(other(4, 'L', '19 elantra'), ['E', 'G']); // Elantra GT and Elantra.
assert.deepEqual(other(3, 'K', '2017'), []); // A year alone doesn’t name a car.
assert.deepEqual(compare(2, 'A', '20 sonata').elsewhere, []);

assert.equal(compare(2, 'A', 'EV6 2025').noMatch, true);
assert.equal(compare(3, 'K', '2025 GV8').noMatch, true);
assert.equal(compare(3, 'K', '2025 GV8O').noMatch, true);
assert.equal(compare(3, 'K', 'GV  80 2025').buyLetter, 'Q');
assert.equal(compare(2, 'A', '2025 EV9').buyLetter, 'R');
assert.equal(compare(2, 'N', 'Sportage 2028').noMatch, true);
assert.deepEqual(compare(3, 'K', '   '), defaults);
assert.deepEqual(savedCatalog.examples.K[0].model, 'Kia Carnival');

// Another model’s code is never ignored, even half typed.
for (const [term, letters] of [['genesis gv80', 'MQ'], ['genesis g70', 'FL'], ['2016 genesis g90', ''], ['genesis gv7', ''], ['2015 genesis coupe', '']]) {
  const result = compare(9, 'J', term);
  assert.ok(result.noMatch, term);
  if (letters) assert.deepEqual(result.elsewhere.map(other => other.letter).sort().join(''), letters, term);
}
assert.deepEqual(listed(compare(9, 'J', '2015 hyundai genesis')), ['2015–16 Hyundai Genesis']);

// Naming the HDA level picks a side only when both match.
for (const [term, letter] of [['2022 ioniq 5 hda2', 'Q'], ['ioniq 5 with HDA II 2023', 'Q'], ['2022 ioniq 5 hda1', 'K'],
  ['2022 ioniq 5 no hda2', 'K'], ['2022 ioniq 5 without HDA', 'K'], ['2022 ioniq 5 w/out hda2', 'K'], ['2022 ioniq 5 w/ hda2', 'Q'], ['2025 gv80 hda1', 'Q']]) {
  const result = compare(3, 'K', term);
  assert.ok(!result.both && !result.noMatch, term);
  assert.equal(result.preferred.letter, letter, term);
}
for (const [group, letter, term] of [[3, 'K', '2022 ioniq 5 hda'], [3, 'K', 'ioniq 5 hda 2022'], [3, 'K', '2022 ioniq 5 doesn’t have hda2'],
  [3, 'K', '2022 ioniq 5 without the hda2'], [2, 'A', '2025 k4 hda 1.6t']]) {
  assert.equal(compare(group, letter, term).both, true, term);
}
assert.deepEqual(listed(compare(3, 'K', '2022 elantra non hda')), listed(compare(3, 'K', '2022 elantra')));

// Say when other versions of the car are on another harness.
for (const [group, letter, term, expected] of [[2, 'A', '21 sorento', ['K']], [3, 'K', '2023 ioniq 5', ['Q']], [2, 'A', '24 kona', ['L']],
  [2, 'A', '20 sonata', []], [3, 'K', '2022 ioniq 5 hda1', []], [3, 'K', '2024 ioniq 5 no hda2', []],
  [3, 'O', '2023 kona electric', ['R']], [3, 'O', '2023 kona electric no hda2', []], [2, 'A', '2021', []], [3, 'K', '20 sonata', []], [3, 'K', '', []]]) {
  assert.deepEqual(compare(group, letter, term).alsoListed, expected, term);
}

// A make, year or powertrain alone doesn’t name a car.
for (const term of ['kia', '2023', 'hybrid', 'genesis', 'kia 2025', '2026 kia ev']) assert.equal(compare(1, 'M', term).named, false, term);
for (const term of ['gv80', '2023 gv', 'kia k5', 'ioniq 5 n']) assert.equal(compare(1, 'M', term).named, true, term);
// So it doesn’t change what to buy, even when every match is on the HDA2 side.
for (const term of ['2027', '2024 genesis']) {
  const result = compare(3, 'K', term);
  assert.ok(!result.primary.length && result.secondary.length, term);
  assert.equal(result.buyLetter, 'K', term);
}

// A range includes the years between its ends.
for (const term of ['2020-2024 elantra', '20–24 Elantra', 'elantra 2019 - 2027']) {
  assert.ok(listed(compare(3, 'K', term)).includes('2021–23 Hyundai Elantra'), term);
}
assert.ok(!listed(compare(3, 'K', '2017-2020 elantra')).includes('2021–23 Hyundai Elantra'));
// Sizes and counts aren’t years.
for (const extra of [' 20 inch', ' 12-hole', ' 12 pin']) assert.deepEqual(compare(3, 'K', '2026 ioniq 5').secondary, compare(3, 'K', '2026 ioniq 5' + extra).secondary, extra);

// Naming a region with an exception recommends the same harness as its note.
for (const [group, letter, term, preferred, buyLetter] of [
  [3, 'K', '2023 ioniq 5 europe', 'Q', 'Q'], [3, 'K', '2023 Ioniq 5 Europe no HDA2', 'Q', 'Q'], [3, 'K', 'european ioniq 5 2022', 'Q', 'Q'],
  [4, 'L', '2024 ev6 southeast asia hda1', 'P', 'P'], [1, 'M', '2024 sorento middle east', 'S', 'M'],
  [3, 'K', '2023 Ioniq 5 EU no HDA2', 'Q', 'Q'],
  // Another market isn’t the exception, even if part of its name is the same.
  [3, 'K', '2023 ioniq 5 usa no hda2', 'K', 'K'], [4, 'L', '2024 EV6 Southeast US no HDA2', 'L', 'L'],
  [4, 'L', '2024 EV6 East Asia no HDA2', 'L', 'L'],
  // Ruling a region out doesn’t name it.
  [3, 'K', '2023 ioniq 5 non-europe hda1', 'K', 'K'], [3, 'K', 'ioniq 5 not european, no hda2', 'K', 'K'],
  [4, 'L', '2023 ev6 outside southeast asia', 'L', 'L'], [3, 'K', 'ioniq 5 usa, not european', 'K', 'K'],
  // Ruling something else out doesn’t affect the region.
  [3, 'K', '2023 ioniq 5 europe not hda2', 'Q', 'Q'], [3, 'K', '2023 ioniq 5 eu not sure', 'Q', 'Q'],
]) {
  const result = compare(group, letter, term);
  assert.equal(!!result.marketNote, !/us|outside/i.test(term), term);
  assert.equal(result.preferred.letter, preferred, term);
  assert.equal(result.buyLetter, buyLetter, term);
}
assert.deepEqual(listed(compare(1, 'M', '2024 sorento middle east')), ['2024 Kia Sorento (Middle East)']);
assert.equal(compare(1, 'M', '2024 sorento').noMatch, true);
assert.equal(compare(1, 'M', '2024 sorento east coast').noMatch, true);
for (const hda of ['', ' no hda2', ' hda1']) assert.deepEqual(compare(2, 'A', '2024 sorento middle east' + hda).alsoListed, ['S'], hda);

// A car sold in one market doesn’t match a search for another.
for (const [group, letter, term] of [[4, 'L', '2025 carnival'], [3, 'K', '2022 gv70 electrified'], [2, 'A', '2023 kona ev hda2']]) {
  assert.ok(compare(group, letter, term).secondary.every(row => / only\)$/i.test(row.model)), term);
  for (const market of [' usa', ' usa not sure', ' u.s.']) assert.equal(compare(group, letter, term + market).secondary.length, 0, term + market);
}
assert.equal(compare(4, 'L', '2025 carnival australia').buyLetter, 'P');
for (const term of ['2025 carnival usa non-hybrid', '2025 carnival outside australia', '2025 carnival not from australia']) {
  assert.equal(compare(4, 'L', term).buyLetter, undefined, term);
}
assert.ok(!listed(compare(3, 'K', '2022 elantra non-europe'))[0].includes('Non-SCC'));

// The current lists can drop a harness’s only car.
{
  const { T, ...examples } = savedCatalog.examples;
  const options = optionsFor(2, 'N');
  const result = compareVehicles(options, { ...savedCatalog, examples }, '', 'T');
  assert.ok(T.length && !result.secondary.length && !result.searchExample);
  assert.equal(result.buyLetter, 'N');
}
assert.ok(listed(compare(2, 'A', 'kia optima k5')).length); // Two names for one car.

// The sample search on every result finds a car listed under that harness.
for (const { id, connectors } of connectorData.groups) {
  for (const { letter, hda2, pairedWith } of connectors) {
    const options = optionsFor(id, hda2 ? pairedWith : letter);
    const { searchExample } = compareVehicles(options, savedCatalog, '', letter);
    const { primary, secondary } = compareVehicles(options, savedCatalog, searchExample, letter);
    assert.ok((hda2 ? secondary : primary).length, letter + ' ' + searchExample);
  }
}

assert.match(savedCatalog.updated, /^\d\d\/\d\d\/20\d\d$/);
assert.equal(listDate(new Date(2027, 0, 2)), '01/02/2027');

const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => new Response('incomplete source');
  assert.deepEqual(await refreshCatalog(), savedCatalog);
  // The date moves only when every source loads.
  const source = 'abcdefghijklmnopqrst'.repeat(5).replace(/./g, (letter, i) =>
    `HyundaiCarDocs("Kia Test ${i} 2024", car_parts=CarParts.common([CarHarness.hyundai_${letter}])),\n`)
    + ['Hyundai Elantra 2021-23', 'Hyundai Elantra 2024-26', 'Kia Telluride 2020-22', 'Kia Telluride 2023-25'].map(name =>
      `HyundaiCarDocs("${name}", car_parts=CarParts.common([CarHarness.hyundai_k])),\n`).join('');
  globalThis.fetch = async () => new Response(source);
  // A branch only adds its own cars, not its old copy of the rest.
  assert.deepEqual((await fetchDefinitions('elantra')).map(([name]) => name), ['Hyundai Elantra 2024-26']);
  assert.deepEqual((await fetchDefinitions('palisade')).map(([name]) => name), ['Kia Telluride 2023-25']);
  assert.equal((await refreshCatalog()).updated, listDate());
  globalThis.fetch = async url => new Response(url.includes('commaai') ? '' : source);
  assert.equal((await refreshCatalog()).updated, savedCatalog.updated);
  globalThis.fetch = async () => { throw new Error('offline'); };
  assert.deepEqual(await refreshCatalog(), savedCatalog);
} finally {
  globalThis.fetch = originalFetch;
}
console.log('openDBC example, source, regional exception and fallback checks passed.');
