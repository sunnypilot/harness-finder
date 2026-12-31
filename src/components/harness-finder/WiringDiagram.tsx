import patterns from '../../data/wire-patterns.json';
import ConnectorDiagram from './ConnectorDiagram';
import { PlugCanvas, type PlugViewer } from './PlugViewer';

// Each pattern is read from the wire side with the latch up: 1 is a wire, 0 is empty, ? is optional.
function rowsFor(letter: string) {
  return patterns.find(pattern => pattern.letters.includes(letter))?.rows;
}

export function hasOptionalWire(letter: string) {
  return rowsFor(letter)?.some(row => row.includes('?')) ?? false;
}

export function WireKey({ optional }: { optional: boolean }) {
  return (
    <div className="wire-key">
      <span className="populated">Populated</span>
      {optional && <span className="optional">Optional</span>}
      <span className="empty">Empty</span>
    </div>
  );
}

export function WireCount({ letter }: { letter: string }) {
  const rows = rowsFor(letter);
  if (!rows) return null;
  const [top, bottom] = rows.map(row => [...row].filter(pin => pin === '1').length);
  return (
    <span className="wire-count">
      <strong>{top + bottom}{hasOptionalWire(letter) && ` or ${top + bottom + 1}`} wires</strong>
      <span>{top} on top · {bottom} below</span>
    </span>
  );
}

// Seen from the plug side, each row runs the other way. The latch stays up.
function viewedRows(rows: string[], side: 'back' | 'face') {
  return side === 'back' ? rows : rows.map(row => [...row].reverse().join(''));
}

const pinNames: Record<string, string> = { '1': 'populated', '?': 'optional', '0': 'empty' };

function describe(letter: string, side: 'back' | 'face', rows: string[]) {
  const description = rows.map(row => [...row].map(pin => pinNames[pin]).join(', ')).join('. Bottom row, ');
  return `Hyundai ${letter} wiring. ${side === 'back' ? 'Wire side' : 'Plug side'}, left to right. Top row, ${description}.`;
}

// The wire pattern on a plug that turns, or on outlines of both sides in the Diagrams view.
export default function WiringDiagram({ letter, viewer, housing }: {
  letter: string;
  viewer: PlugViewer;
  housing: string;
}) {
  const { view } = viewer;
  const rows = rowsFor(letter);
  if (!rows) return null;
  const family = housing.split('-')[0];
  if (view === 'flat') {
    return (
      <span className={`diagram-pair ${family}`}>
        {(['back', 'face'] as const).map(side => {
          const pins = viewedRows(rows, side);
          return (
            <span key={side} role="img" aria-label={describe(letter, side, pins)}>
              {side === 'back' ? 'Wire side' : 'Plug side'}
              <ConnectorDiagram housing={housing} side={side} rows={pins} />
            </span>
          );
        })}
      </span>
    );
  }

  const alt = describe(letter, view, viewedRows(rows, view));
  const image = letter.toLowerCase() + (housing === 'compact-red' ? '-red' : '');
  return (
    <span className={`wire-stage ${family}`}>
      <PlugCanvas viewer={viewer} housing={housing} pattern={rows.join('')} alt={alt}>
        <img width="900" height="720" alt={alt}
          src={`/images/connectors/3d/wiring/${image}-${view}.webp`} />
      </PlugCanvas>
    </span>
  );
}
