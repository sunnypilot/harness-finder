import ConnectorDiagram, { Housing } from './ConnectorDiagram';
import { PlugCanvas, type PlugViewer } from './PlugViewer';

// A housing that turns, beside an outline of its plug side that doesn't.
export default function NotchComparison({ housing, viewer }: { housing: string; viewer: PlugViewer }) {
  const { view, profile } = viewer;
  const [family, color = housing === 'rain' ? 'black' : 'white'] = housing.split('-');
  const side = view === 'face' ? 'Plug side' : 'Wire side';
  return (
    <span className="notch-comparison" data-family={family}>
      {view !== 'flat' && (
        <PlugCanvas key={housing} viewer={viewer} housing={housing} alt={`${color} housing, ${profile ? 'side view' : side}`}>
          <span className="notch-still">
            <Housing name={housing} view={view} alt={`${color} housing, ${side}`} />
          </span>
        </PlugCanvas>
      )}
      <span className="notch-reference" aria-hidden="true">
        <ConnectorDiagram housing={housing} />
        {view !== 'flat' && <span>{(view === 'back' || profile) && 'Plug side'}</span>}
      </span>
    </span>
  );
}
