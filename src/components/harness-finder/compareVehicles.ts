import connectorData from '../../data/connector-groups.json' with { type: 'json' };
import type { Catalog, Example } from '../../data/hda-examples';
import type { getHarnessOptions } from './resolveHarness';

type Options = NonNullable<ReturnType<typeof getHarnessOptions>>;

// “HDA2” or “no HDA” in a search picks a side when the car is listed on both.
function mentionsHDA2(query: string) {
  const text = query.toLowerCase();
  if (/\b(?:no|non|not|without|wo|w\/o(?:ut)?)[\s-]*hda|\bhda[\s-]*(?:1|i)\b(?!\.\d)/.test(text)) return false;
  // “Doesn’t have HDA2” could mean anything, so it doesn’t pick a side.
  const unclear = /\b(?:no|non|not|without)\b|n['’]t\b/.test(text);
  return /\bhda[\s-]*(?:2|ii)\b(?!\.\d)/.test(text) && !unclear ? true : undefined;
}

// Markets with their own openDBC entries, and the US, where those entries don’t apply.
// The first group is set when the search rules the market out, such as “not Europe”.
const markets = Object.entries({
  'Southeast Asia': 'south[\\s-]?east[\\s-]asian?',
  Europe: 'europe(?:an)?|eu|uk',
  'Middle East': 'middle[\\s-]east(?:ern)?',
  Korea: 'korean?',
  China: 'china|chinese',
  Australia: 'australian?',
  US: 'usa?|u\\.s(?:\\.a)?|united states|north america|canada',
}).map(([market, names]) => ({
  market, pattern: new RegExp(`(\\b(?:not|non|outside|except)[\\s-]+(?:(?:in|from|the)\\s+)?)?\\b(?:${names})\\b`, 'g'),
}));

// Normalize model codes before splitting the query, regardless of the year’s position.
function words(text: string) {
  return text.toLowerCase()
    // HDA is handled above. Battery and wheel sizes, seat counts and wire counts aren’t model numbers or years.
    .replace(/\b(?:(?:no|non|not|with|without|wo|w\/(?:o(?:ut)?)?)[\s-]*)?\bhda(?:[\s-]*(?:\d|i+)\b(?!\.\d))?/g, ' ')
    .replace(/\b\d+(?:\.\d+)?[\s-]*(?:kwh|cyl|seat|door|inch|hole|pin|wire)\w*/g, ' ')
    .replace(/\bmy[\s-]*(?=\d\d)/g, '')
    .replace(/\b(20\d\d)\.5\b/g, '$1')
    .replace(/\b(?:non|not)[\s-]*hybrid\b|\b(?:gasoline|petrol)\b/g, 'gas')
    .replace(/\bphev\b/g, 'plug in hybrid')
    .replace(/\bhev\b/g, 'hybrid')
    .replace(/\bbev\b/g, 'ev')
    .replace(/\bplugin\b/g, 'plug in')
    .replace(/\b((?:20)?\d\d)(?=[a-z]{2})/g, '$1 ')
    .replace(/\bsanta(fe|cruz)(?=\d|\b)/g, 'santa $1 ')
    .replace(/(\d\.\d)[a-z]*/g, '$1 ')
    .replace(/\b([a-z]{4,})[\s-]*(\d+)(n|pe)?\b(?!\.\d)/g, '$1 $2 $3')
    .replace(/\b(gv|g)[\s-]*([6-9]0)\b/g, '$1$2')
    .replace(/\b(ev|k|lfa)[\s-]*(\d)\b/g, '$1$2')
    .replace(/\bi[\s-]*30\b/g, 'i30')
    .match(/\d\.\d|[a-z0-9]+/g) ?? [];
}

// Allow one typo in a name, including swapped letters. Years and model codes
// must stay distinct (G80 vs GV80, EV6 vs EV9, K4 vs K5).
function sameWord(word: string, term: string) {
  // “Plus” is a trim, not a misspelled “plug”.
  if (word === term || term === 'plus') return word === term;
  if (Math.abs(word.length - term.length) > 1 || !/^[a-z]{4,}$/.test(term) || !/^[a-z]{4,}$/.test(word)) return false;
  let i = 0;
  while (word[i] === term[i]) i++;
  if (word.length > term.length) return word.slice(i + 1) === term.slice(i);
  if (word.length < term.length) return word.slice(i) === term.slice(i + 1);
  return word.slice(i + 1) === term.slice(i + 1)
    || (word[i] === term[i + 1] && word[i + 1] === term[i] && word.slice(i + 2) === term.slice(i + 2));
}

// Also accept a word or engine size that’s still being typed.
function matchesWord(word: string, term: string) {
  if (/^\d+$/.test(term)) return word === term || word.startsWith(term + '.');
  // “Elantra N” is not “Elantra Non-SCC”.
  return sameWord(word, term) || (/^[a-z]+$/.test(term) && word !== 'non' && word.startsWith(term));
}

// 2020, 20 or a year still being typed. No model uses these numbers.
const isYear = (term: string) => /^(?:20\d\d?|[12]\d?)$/.test(term);

// Two years are a range, so any car sold in between counts. A year still being typed only counts alone.
function coversYears(years: string, terms: string[]) {
  const first = Number(years.slice(0, 4)), last = 2000 + Number(years.slice(-2));
  const complete = terms.filter(term => term.length % 2 === 0).map(term => 2000 + Number(term.slice(-2)));
  if (complete.length) return first <= Math.max(...complete) && last >= Math.min(...complete);
  for (let year = first; year <= last; year++) {
    if (terms.some(term => String(year).startsWith(term) || String(year).slice(2).startsWith(term))) return true;
  }
  return false;
}

function describe({ model: text, years }: Pick<Example, 'model' | 'years'>) {
  const name = words(text.split(' (')[0]).slice(1).join(' ');
  const model = name.match(/^(?:santa \w+|ioniq \d|\S+)/)?.[0].split(' ') ?? [];
  const electric = /\b(?:ev\d?|electric|electrified|gv60|ioniq \d)\b/.test(name);
  return {
    years, model, electric,
    gas: !electric && !/hybrid|diesel/.test(name),
    variant: name.split(' ').slice(model.length),
    // Owners use “EV” and “Electric” interchangeably.
    tokens: electric ? [...words(text), 'ev', 'electric'] : words(text),
  };
}

type Car = ReturnType<typeof describe>;
const engine = /^\d\.\d$/;
const trim = /^(?:advanced|performance|prestige|standard)$/;

// Would ignoring this word turn the search into a different car?
function changesCar(term: string, car: Car, cars: Car[]) {
  return /^(?:\d+|ev|plug|gas|xl)$/.test(term)
    // Genesis is also a Hyundai model. A GV80 or Genesis Coupe is a different car, even half typed.
    || (car.model[0] === 'genesis' && /^(?:gv?\d*|coupe)$/.test(term))
    || ['hybrid', 'electric', 'electrified', 'diesel'].some(word => matchesWord(word, term))
    || (engine.test(term) && (car.electric || car.tokens.some(token => engine.test(token))))
    || (trim.test(term) && car.tokens.some(token => trim.test(token)))
    || cars.some(other => other.model.join() === car.model.join() && other.variant.includes(term));
}

// Count the ignored words, or return null if it can’t be the car.
function ignoredWords(car: Car, terms: string[], cars: Car[]) {
  const years = terms.filter(isYear);
  if (years.length && !coversYears(car.years, years)) return null;
  const names = terms.filter(term => !isYear(term));
  const extra = names.filter(term => term === 'gas' ? !car.gas : !car.tokens.some(word => matchesWord(word, term)));
  if (!extra.length) return 0;
  // Ignore trims such as “Limited” only when the rest names the model.
  const named = car.model.every(word => names.some(term => sameWord(word, term)));
  return named && !extra.some(term => changesCar(term, car, cars)) ? extra.length : null;
}

// Does the search name a model, or only a make, year or powertrain?
function namesModel({ model: [model] }: Car, terms: string[]) {
  return (model !== 'genesis' || terms.length > 1)
    && terms.some(term => !isYear(term) && term !== 'ev' && matchesWord(model, term));
}

// `letter` is the harness being shown, which the sample search should find.
export function compareVehicles(options: Options, catalog: Catalog, query: string, letter = options.base.letter) {
  const { group, base, hda2, canSwap } = options;
  const inMarkets = new Set<string>(), ruledOut = new Set<string>();
  const terms = words(markets.reduce((text, { market, pattern }) => text.replace(pattern, (_, not) => {
    (not ? ruledOut : inMarkets).add(market);
    return ' ';
  }), query.toLowerCase()));
  const searching = query.trim() !== '';
  // Naming a market drops the cars sold only in others and brings in its exceptions.
  const sold = ({ region }: { region?: string }) =>
    !region || region.split(' and ').some(place => inMarkets.size ? inMarkets.has(place) : !ruledOut.has(place));
  const exceptions = new Map(Object.values(catalog.marketNotes).filter(note => inMarkets.size && sold(note))
    .map(({ letter, years, model, region, url }) => [letter, { years, model: `${model} (${region})`, url, routes: 0 }]));
  const examples = (letter: string) => [...(catalog.examples[letter] ?? []).filter(sold), exceptions.get(letter) ?? []].flat();
  const letters = connectorData.groups.flatMap(({ connectors }) => connectors.map(({ letter }) => letter));
  const cars = new Map<Example, Car>(letters.flatMap(examples).map(row => [row, describe(row)]));
  const all = [...cars.values()];
  const ranked = (letter: string) => examples(letter).sort((a, b) => b.routes - a.routes);
  // Every word should match. If no car manages that, keep the ones that come closest.
  function closest(rows: Example[]) {
    const counts = rows.map(row => terms.length ? ignoredWords(cars.get(row)!, terms, all) : null);
    const fewest = Math.min(...counts.filter(count => count !== null));
    return rows.filter((_, i) => counts[i] === fewest);
  }

  const baseRows = ranked(base.letter);
  const pairRows = hda2 ? ranked(hda2.letter) : [];
  // The plug is already matched, so look within its pair first.
  const pair = [...baseRows, ...pairRows];
  const matches = searching ? closest(pair) : pair;
  // In an exception’s market, the car is wired like an HDA2 car whatever its HDA level.
  const regional = !!hda2 && matches.includes(exceptions.get(hda2.letter)!);
  const hasHDA2 = regional || mentionsHDA2(query);
  const side = hasHDA2 === undefined ? pair : hasHDA2 ? pairRows : baseRows;
  const found = matches.some(row => side.includes(row)) ? matches.filter(row => side.includes(row)) : matches;
  const primary = baseRows.filter(row => found.includes(row));
  const secondary = pairRows.filter(row => found.includes(row));
  const example = ranked(letter)[0];
  const searchExample = example && `${example.years.slice(0, 4)} ${example.model.replace(/^(Hyundai|Kia|Genesis) /, '').split(' (')[0]}`;
  const noMatch = searching && !found.length;
  // A make or year narrows the list without naming a car.
  const named = found.some(row => namesModel(cars.get(row)!, terms));
  const both = named && primary.length > 0 && secondary.length > 0;
  // A model can narrow this pair, never switch to another connector or confirm HDA.
  const preferred = (canSwap || !hda2) && !noMatch ? (named && !primary.length ? hda2 : base) : undefined;

  // Point out a car that belongs to another plug or wire pattern, without recommending its harness.
  const others = searching ? closest([...cars.keys()]).filter(row => namesModel(cars.get(row)!, terms) && !pair.includes(row)) : [];
  const otherHarnesses = connectorData.groups.flatMap(({ id, housing, connectors }) => connectors.map(({ letter, hda2 }) => ({
    letter, hda2, housing, samePlug: id === group.id, rows: ranked(letter).filter(row => others.includes(row)),
  }))).filter(({ rows }) => rows.length).sort((a, b) => Number(b.samePlug) - Number(a.samePlug));
  const elsewhere = noMatch ? otherHarnesses : [];
  // With no separate HDA2 adapter, the purchase is the same for either answer.
  const oneAdapter = !hda2?.exists;
  const buyLetter = oneAdapter ? (elsewhere.length ? undefined : base.letter) : preferred?.letter;
  // A gas model and its hybrid can use different harnesses.
  const alsoListed = noMatch ? [] : [
    ...(both ? [letter === base.letter ? hda2!.letter : base.letter] : []), ...otherHarnesses
      .filter(other => hasHDA2 === undefined || other.hda2 === null || other.hda2 === hasHDA2
        || other.rows.includes(exceptions.get(other.letter)!)).map(other => other.letter),
  ];
  const hasYear = terms.some(isYear);
  const names = terms.filter(term => !isYear(term));
  const unlistedYear = noMatch && !elsewhere.length && hasYear
    && all.some(car => namesModel(car, names) && ignoredWords(car, names, all) !== null);

  const note = catalog.marketNotes[base.letter];
  const noted = note && (!searching || (terms.length > 0 && sold(note) && ignoredWords(describe(note), terms, all) !== null));
  return {
    base, hda2, primary, secondary, preferred, buyLetter, noMatch, both, searching, searchExample, elsewhere, alsoListed, named, hasYear, unlistedYear,
    marketNote: noted ? note : undefined, regional,
  };
}
