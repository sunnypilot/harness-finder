import { useEffect, useRef, useState } from 'react';
import { refreshCatalog, savedCatalog, type Example } from '../../data/hda-examples';
import type { compareVehicles } from './compareVehicles';
import { Housing } from './ConnectorDiagram';
import { comesInRed } from './resolveHarness';

export type Comparison = ReturnType<typeof compareVehicles>;

// The saved vehicle list, replaced by the current openDBC lists once they load.
export function useVehicleCatalog() {
  const [catalog, setCatalog] = useState(savedCatalog);
  useEffect(() => {
    let active = true;
    refreshCatalog().then(next => { if (active) setCatalog(next); });
    return () => { active = false; };
  }, []);
  return catalog;
}

// `query` follows the field after a pause in typing, so the results change together.
export function useVehicleSearch() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const pending = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pending.current), []);

  function onChange(value: string) {
    window.clearTimeout(pending.current);
    setInput(value);
    // Clearing the field takes effect immediately.
    if (!value.trim()) setQuery(value);
    else pending.current = window.setTimeout(() => setQuery(value), 200);
  }
  return { query, busy: input !== query, field: { value: input, onChange } };
}

export function SearchField({ value, example, onChange }: { value: string; example?: string; onChange: (value: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <label className="vehicle-label" htmlFor="vehicle-query">Find your car</label>
      <div className="vehicle-search">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" />
        </svg>
        <input ref={field} id="vehicle-query" type="search" placeholder={example ? `e.g. ${example}` : 'Model or year'}
          autoComplete="off" spellCheck={false} maxLength={80} value={value} onChange={event => onChange(event.target.value)} />
        {value && (
          <button type="button" aria-label="Clear vehicle search" onClick={() => { onChange(''); field.current?.focus(); }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
    </>
  );
}

// Cars listed under a harness, each linked to its openDBC entry. `compact` shows three until expanded.
export function VehicleList({ rows, letter, compact }: { rows: Example[]; letter: string; compact?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const visible = compact && !expanded ? rows.slice(0, 3) : rows;
  return (
    <>
      <ul className="vehicle-list" aria-label={`Vehicle examples for Hyundai ${letter}`}>
        {visible.map(({ years, model, url }) => (
          <li key={years + model}>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <span>{years}</span><span>{model}</span>
            </a>
          </li>
        ))}
      </ul>
      {compact && rows.length > 3 && (
        <button type="button" className="vehicle-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer' : `Show all ${rows.length} examples`}
        </button>
      )}
    </>
  );
}

export function ListDate({ date }: { date: string }) {
  return <p className="list-date">Last updated {date}</p>;
}

// A regional exception to the vehicle list, with a small link to where it is documented.
export function MarketNote({ entry }: { entry?: { note: string; url: string } }) {
  if (!entry) return null;
  return (
    <p className="market-note">
      {entry.note}&nbsp;<a className="market-source" href={entry.url} target="_blank" rel="noopener noreferrer"
        aria-label="View source for this market note" title="Source">
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor"
          strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9.5 2H14v4.5M14 2 7 9M6 3H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-3" />
        </svg>
      </a>
    </p>
  );
}

// The searched car is listed under a harness the owner’s answers didn’t lead to.
export function OtherHarnesses({ elsewhere }: { elsewhere: Comparison['elsewhere'] }) {
  return elsewhere.map(({ letter, housing, samePlug, rows }) => (
    <section className="harness-card" key={letter}>
      <div className="other-plug">
        <div>
          <p>{samePlug ? 'Same plug, different wires' : 'Different plug'}</p>
          <h3>Hyundai {letter}</h3>
        </div>
        {!samePlug && (
          <span className="other-plug-picture">
            <Housing name={housing} view="face" alt={`Plug for Hyundai ${letter}`} />
            {comesInRed(letter) && <Housing name="compact-red" view="face" alt="The same plug in red" />}
          </span>
        )}
      </div>
      <VehicleList letter={letter} rows={rows} compact />
    </section>
  ));
}

type HeadingProps = { result: Comparison; as?: 'h2' | 'h3' };

export function ElsewhereHeading({ result: { elsewhere, hasYear }, as: Heading = 'h2' }: HeadingProps) {
  return (
    <>
      <Heading className="step-heading">
        {elsewhere.length === 1 ? <>That car is listed under Hyundai&nbsp;{elsewhere[0].letter}</> : 'That car is listed under other harnesses'}
      </Heading>
      <p className="step-hint">
        {elsewhere.length > 1 && !hasYear ? 'Add the year to narrow it down.'
          : elsewhere.every(other => other.samePlug) ? 'Compare your wire pattern again before buying.'
          : `Does your plug look like ${elsewhere.length === 1 ? 'this' : 'one of these'}?`}
      </p>
    </>
  );
}

export function NoMatchHeading({ result, query, as: Heading = 'h2' }: HeadingProps & { query: string }) {
  return (
    <>
      <Heading className="step-heading">No match for “<bdi>{query.trim()}</bdi>”</Heading>
      <p className="step-hint">
        {result.unlistedYear ? 'That year isn’t listed. Try just the model.' : 'Try just the model and year.'}
      </p>
    </>
  );
}

// Other versions of the searched car, such as its hybrid, can use another harness.
export function AlsoListed({ result: { alsoListed, hasYear } }: { result: Comparison }) {
  if (!alsoListed.length) return null;
  const letters = new Intl.ListFormat('en', { type: 'disjunction' }).format(alsoListed);
  return <p className="step-hint">{hasYear ? <>Some versions use Hyundai&nbsp;{letters}.</> : 'Add the year to narrow it down.'}</p>;
}

// Sends the owner back to the answer that doesn’t fit the car: the plug if it differs, otherwise the wiring.
export function RecheckButton({ elsewhere, onRecheck }: { elsewhere: Comparison['elsewhere']; onRecheck: (step: 4 | 6) => void }) {
  const wrongPlug = elsewhere.some(other => !other.samePlug);
  return (
    <button type="button" className="search-action" onClick={() => onRecheck(wrongPlug ? 4 : 6)}>
      {wrongPlug ? 'Check the plug again' : 'Check the wiring again'}
    </button>
  );
}
