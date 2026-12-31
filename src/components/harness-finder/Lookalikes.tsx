import { Housing } from './ConnectorDiagram';
import type { ConnectorColor, Lookalike } from './types';

// Other plugs under the camera cover. `marker` is where each device sits in the G80 photo, in percent.
export const lookalikes: Record<Lookalike, {
  color: 'white' | 'black'; pattern: string; shape: string; label: string; device: string;
  marker: { x: number; y: number; alt: string };
}> = {
  mirror: {
    color: 'white',
    pattern: '2 rows of 5',
    shape: 'Tall center latch',
    label: 'Mirror',
    device: 'mirror plug',
    marker: { x: 37, y: 34, alt: 'G80 mirror connector on the stalk, left of the round rain sensor' },
  },
  rain: {
    color: 'black',
    pattern: '1 row of 3',
    shape: 'Single tab on the right',
    label: 'Rain / light sensor',
    device: 'rain sensor',
    marker: { x: 61, y: 46, alt: 'G80 round rain sensor above the silver LKAS camera' },
  },
  defog: {
    color: 'white',
    pattern: '1 row of 6',
    shape: 'Low profile with a center latch',
    label: 'Defog sensor',
    device: 'defog sensor',
    marker: { x: 19, y: 40, alt: 'G80 defog sensor with the white connector above the dash cam' },
  },
};

export function matchingLookalikes(color: ConnectorColor) {
  return (Object.keys(lookalikes) as Lookalike[]).filter(id =>
    !color || color === 'other' || lookalikes[id].color === color
  );
}

// Shown under the color choices, for an owner holding a smaller plug.
export function LookalikePlugs({ color, onPick }: { color: ConnectorColor; onPick: (id: Lookalike) => void }) {
  const matches = matchingLookalikes(color);
  if (!matches.length) return null;
  return (
    <section className="nearby">
      <h3>Fewer than 12 holes?</h3>
      <div className="nearby-grid" role="group" aria-label="Other plugs under the cover">
        {matches.map(id => (
          <button type="button" className="connector-option" key={id} onClick={() => onPick(id)}>
            <Housing name={id} view="face" />
            <strong>{lookalikes[id].pattern}</strong>
            <span>{lookalikes[id].label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

// Replaces the heading of the camera plug step after a lookalike was picked.
export function WrongPlug({ id, onRetry }: { id: Lookalike; onRetry: () => void }) {
  const { device, pattern, marker } = lookalikes[id];
  return (
    <>
      <h2 className="step-heading">
        <svg className="wrong-plug-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="11" fill="currentColor" />
          <path d="m8 8 8 8m0-8-8 8" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
        </svg>Nope, that’s likely the {device}
      </h2>
      <div className="plug-correction">
        <div className="plug-clue">
          <Housing name={id} view="angle" />
          <span>{pattern}</span>
        </div>
        <p className="step-subtitle">Use the 12-hole plug on the LKAS camera unit (silver box).</p>
        <button type="button" className="plug-retry" onClick={onRetry}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 4v6h6M3 10a9 9 0 1 1 2 8" />
          </svg>
          Try again
        </button>
        <figure className="wrong-unit">
          <img src="/images/setup/installed/g80.webp" alt={marker.alt} />
          <svg viewBox="0 0 32 32" aria-hidden="true" style={{ left: marker.x + '%', top: marker.y + '%' }}>
            <path d="M5 5 27 27M5 27 27 5" stroke="white" strokeWidth="8" strokeLinecap="round" />
            <path d="M5 5 27 27M5 27 27 5" stroke="#d82036" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </figure>
      </div>
    </>
  );
}
