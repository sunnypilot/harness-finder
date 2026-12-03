import { useReducer, useMemo, useState, useEffect } from 'react';
import type { State, Action, Step as StepType } from './types';
import SelectionGrid from './SelectionGrid';
import NavigationBar from './NavigationBar';
import ConnectorDiagram from './ConnectorDiagram';
import connectorData from '../../data/connector-groups.json';
import { resolveHarness } from './resolveHarness';
import './harness-finder.css';

const STEPS: StepType[] = [
  { id: 0, title: 'Start', description: "Let's find your harness" },
  { id: 1, title: 'Notice', description: 'Before you begin' },
  { id: 2, title: 'Camera Cover', description: 'Remove the camera cover' },
  { id: 3, title: 'Unplug', description: 'Unplug the connector' },
  { id: 4, title: 'Color', description: 'Identify connector color' },
  { id: 5, title: 'Notch Pattern', description: 'Match the notch pattern' },
  { id: 6, title: 'Wiring', description: 'Confirm the wiring pattern' },
  { id: 7, title: 'HDA Level', description: 'Select your HDA level' },
  { id: 8, title: 'Result', description: 'Your recommended harness' },
];

const BREADCRUMB_STEPS = STEPS.filter(s => s.id >= 2);

const initialState: State = {
  currentStep: 0,
  disclaimerAccepted: false,
  selections: {
    connectorColor: null,
    connectorGroup: null,
    connectorLetter: null,
    hdaLevel: null,
  },
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_COLOR':
      return { ...state, selections: { ...state.selections, connectorColor: action.payload } };
    case 'SET_CONNECTOR_GROUP':
      return { ...state, selections: { ...state.selections, connectorGroup: action.payload } };
    case 'SET_CONNECTOR_LETTER':
      return { ...state, selections: { ...state.selections, connectorLetter: action.payload } };
    case 'SET_HDA_LEVEL':
      return { ...state, selections: { ...state.selections, hdaLevel: action.payload } };
    case 'ACCEPT_DISCLAIMER':
      return { ...state, disclaimerAccepted: !state.disclaimerAccepted };
    case 'GO_TO_STEP':
      return { ...state, currentStep: action.step };
    case 'NEXT':
      return { ...state, currentStep: Math.min(state.currentStep + 1, STEPS.length - 1) };
    case 'BACK':
      return { ...state, currentStep: Math.max(state.currentStep - 1, 0) };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
}

function canAdvance(state: State): boolean {
  switch (state.currentStep) {
    case 0: return true;
    case 1: return state.disclaimerAccepted;
    case 2: return true;
    case 3: return true;
    case 4: return state.selections.connectorColor !== null;
    case 5: return state.selections.connectorGroup !== null;
    case 6: return state.selections.connectorLetter !== null;
    case 7: {
      const group = connectorData.groups.find((g) => g.id === state.selections.connectorGroup);
      if (group && !group.hdaDependent) return true;
      return state.selections.hdaLevel !== null;
    }
    default: return false;
  }
}

export default function HarnessFinder() {
  const [state, dispatch] = useReducer(reducer, initialState);

  useEffect(() => { window.scrollTo(0, 0); }, [state.currentStep]);

  return (
    <div className="harness-finder">
      <div className="hf-content">
        {state.currentStep > 1 && <nav className="breadcrumb-stepper" aria-label="Progress">
          <span className="breadcrumb-mobile">
            Step {state.currentStep - 1} of {BREADCRUMB_STEPS.length} — {STEPS[state.currentStep].title}
          </span>
          <span className="breadcrumb-desktop">
            {BREADCRUMB_STEPS.map((step, i) => {
              const isCompleted = step.id < state.currentStep;
              const isActive = step.id === state.currentStep;
              return (
                <span key={step.id} className="breadcrumb-item">
                  <button
                    className={`breadcrumb-link ${isCompleted ? 'completed' : ''} ${isActive ? 'active' : ''}`}
                    onClick={() => isCompleted && dispatch({ type: 'GO_TO_STEP', step: step.id })}
                    disabled={!isCompleted && !isActive}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    {step.title}
                  </button>
                  {i < BREADCRUMB_STEPS.length - 1 && (
                    <span className="breadcrumb-sep" aria-hidden="true">›</span>
                  )}
                </span>
              );
            })}
          </span>
        </nav>}

        <div className="hf-content-inner">
          <StepContent state={state} dispatch={dispatch} />

          {state.currentStep > 1 && state.currentStep < STEPS.length - 1 && (
            <NavigationBar
              onBack={() => dispatch({ type: 'BACK' })}
              onNext={() => dispatch({ type: 'NEXT' })}
              canGoBack={state.currentStep > 0}
              canGoNext={canAdvance(state)}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function StepContent({ state, dispatch }: { state: State; dispatch: React.Dispatch<Action> }) {
  switch (state.currentStep) {
    case 0: return <StepWelcome dispatch={dispatch} />;
    case 1: return <StepDisclaimer state={state} dispatch={dispatch} />;
    case 2: return <StepCameraRemoval state={state} dispatch={dispatch} />;
    case 3: return <StepUnplug state={state} dispatch={dispatch} />;
    case 4: return <StepColor state={state} dispatch={dispatch} />;
    case 5: return <StepNotchMatch state={state} dispatch={dispatch} />;
    case 6: return <StepWiring state={state} dispatch={dispatch} />;
    case 7: return <StepHDA state={state} dispatch={dispatch} />;
    case 8: return <StepResult state={state} dispatch={dispatch} />;
    default: return null;
  }
}

function StepWelcome({ dispatch }: { dispatch: React.Dispatch<Action> }) {
  return (
    <div className="step-content welcome-content">
      <h2 className="step-heading">Find your Hyundai / Kia / Genesis harness</h2>
      <p className="step-subtitle">
        This tool identifies which comma harness fits your car. You'll need the right harness to connect a comma device to your vehicle's lane-keep camera.
      </p>
      <ul className="welcome-checklist">
        <li>You'll need access to the rearview mirror area</li>
        <li>Takes about 3 minutes</li>
        <li>Have the connector unplugged and ready to compare</li>
      </ul>
      <button
        className="welcome-cta"
        type="button"
        onClick={() => dispatch({ type: 'NEXT' })}
      >
        Get Started
      </button>
    </div>
  );
}

function StepDisclaimer({ state, dispatch }: { state: State; dispatch: React.Dispatch<Action> }) {
  return (
    <div className="step-content disclaimer-content">
      <h2 className="step-heading">Before you begin</h2>
      <div className="disclaimer-box">
        <ul className="disclaimer-list">
          <li>This tool provides general guidance based on connector appearance. Results may not be 100% accurate for every vehicle, model year, or region.</li>
          <li>Always verify your connector matches the recommendation before purchasing a harness.</li>
          <li>sunnypilot and its contributors are not responsible for incorrect purchases or compatibility issues.</li>
          <li>Use your own judgment. When in doubt, ask the <a href="https://community.sunnypilot.ai/c/vehicle-talk/hyundai-kia-genesis/11" target="_blank" rel="noopener noreferrer">sunnypilot community</a> before buying.</li>
        </ul>
      </div>
      <label className="disclaimer-checkbox">
        <input
          type="checkbox"
          checked={state.disclaimerAccepted}
          onChange={() => dispatch({ type: 'ACCEPT_DISCLAIMER' })}
        />
        <span>I understand this tool is a guide, not a guarantee</span>
      </label>
      <button
        className="welcome-cta"
        type="button"
        disabled={!state.disclaimerAccepted}
        onClick={() => dispatch({ type: 'NEXT' })}
      >
        Continue
      </button>
    </div>
  );
}

type StepProps = { state: State; dispatch: React.Dispatch<Action> };

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  return (
    <div className="lightbox-overlay" onClick={onClose} role="dialog" aria-label="Enlarged image">
      <img src={src} alt={alt} className="lightbox-image" />
    </div>
  );
}

function ZoomableImage({ src, alt, onZoom }: { src: string; alt: string; onZoom: (src: string, alt: string) => void }) {
  return (
    <img
      src={src}
      alt={alt}
      className="zoomable"
      onClick={() => onZoom(src, alt)}
    />
  );
}

function StepCameraRemoval({ state, dispatch }: StepProps) {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  return (
    <div className="step-content">
      <h2 className="step-heading">Remove the camera cover</h2>
      <p className="step-subtitle">
        Pull back the trim near your rearview mirror to expose the lane-keep camera.
      </p>
      <p className="step-hint">
        If you see more than one device, it's usually the largest one on the right side.
      </p>
      <div className="instructional-card">
        <div className="instructional-images">
          <ZoomableImage src="/images/setup/trim-cover.jpg" alt="Rearview mirror trim cover in place" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
          <ZoomableImage src="/images/setup/trim-pull.jpg" alt="Pulling trim cover away from mirror to expose camera" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
          <ZoomableImage src="/images/setup/trim-remove-1.jpg" alt="Hands pulling trim cover down" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
          <ZoomableImage src="/images/setup/trim-remove-2.jpg" alt="Trim cover removed, camera exposed" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
        </div>
      </div>
      {lightbox && <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  );
}

function StepUnplug({ state, dispatch }: StepProps) {
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  return (
    <div className="step-content">
      <h2 className="step-heading">Unplug the connector</h2>
      <p className="step-subtitle">
        Disconnect the harness connector from the camera. Look at the plug side, not the camera side.
      </p>
      <p className="step-hint">
        You'll compare the notches and color of this plug in the next steps.
      </p>
      <div className="instructional-card">
        <div className="instructional-images">
          <ZoomableImage src="/images/setup/unplug-camera.jpg" alt="Unplugging the LKAS camera connector" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
          <ZoomableImage src="/images/setup/unplug-connector.jpg" alt="Camera connector clip being released" onZoom={(s, a) => setLightbox({ src: s, alt: a })} />
        </div>
      </div>
      {lightbox && <ImageLightbox src={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
    </div>
  );
}

function StepColor({ state, dispatch }: StepProps) {
  const colors = [
    { id: 'white', label: 'White' },
    { id: 'black', label: 'Black' },
    { id: 'blue', label: 'Blue' },
    { id: 'gray', label: 'Gray' },
    { id: 'other', label: "Not sure" },
  ];

  return (
    <div className="step-content">
      <h2 className="step-heading">What color is your connector?</h2>
      <div className="color-selector" role="radiogroup" aria-label="Connector color">
        {colors.map((color) => (
          <button
            key={color.id}
            className={`color-chip ${state.selections.connectorColor === color.id ? 'selected' : ''}`}
            role="radio"
            aria-checked={state.selections.connectorColor === color.id}
            onClick={() => dispatch({ type: 'SET_COLOR', payload: color.id as any })}
          >
            <span className={`color-swatch color-${color.id}`} aria-hidden="true" />
            {color.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function getFilteredGroups(colorSelection: string | null) {
  if (!colorSelection || colorSelection === 'other') return connectorData.groups;
  const colorMap: Record<string, string[]> = {
    white: ['white'],
    black: ['black'],
    blue: ['blue'],
    gray: ['gray'],
  };
  const targetColors = colorMap[colorSelection] || [];
  return connectorData.groups.filter((g) =>
    g.colors.some((c) => targetColors.includes(c))
  );
}

function StepNotchMatch({ state, dispatch }: StepProps) {
  const filtered = useMemo(
    () => getFilteredGroups(state.selections.connectorColor),
    [state.selections.connectorColor]
  );

  return (
    <div className="step-content">
      <h2 className="step-heading">Match the notch pattern</h2>
      <p className="step-subtitle">Select the connector that matches the side plugged into your camera.</p>
      <p className="step-hint">The arrows point to the notches. Focus on the notch positions.</p>
      <div className="connector-grid" role="radiogroup" aria-label="Connector notch pattern">
        {filtered.map((group) => {
          const rep = group.connectors[0];
          const isSelected = state.selections.connectorGroup === group.id;
          return (
            <button
              key={group.id}
              className={`connector-option ${isSelected ? 'selected' : ''}`}
              role="radio"
              aria-checked={isSelected}
              onClick={() => dispatch({ type: 'SET_CONNECTOR_GROUP', payload: group.id })}
            >
              <ConnectorDiagram
                letter={rep.letter}
                highlighted={isSelected}
                variant="notch"
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function getUniqueWiringConnectors(group: typeof connectorData.groups[0]) {
  const seen = new Set<string>();
  return group.connectors.filter((c) => {
    if (c.hda2 === true) return false;
    if (seen.has(c.letter)) return false;
    seen.add(c.letter);
    return true;
  });
}

function StepWiring({ state, dispatch }: StepProps) {
  const group = connectorData.groups.find((g) => g.id === state.selections.connectorGroup);

  if (!group) {
    return (
      <div className="step-content">
        <h2 className="step-heading">Something went wrong</h2>
        <p className="step-subtitle">Could not find your connector group. Please go back and try again.</p>
      </div>
    );
  }

  const wiringOptions = getUniqueWiringConnectors(group);

  return (
    <div className="step-content">
      <h2 className="step-heading">Match the wire pattern</h2>
      <p className="step-subtitle">Green squares mark wire positions — select the closest match.</p>
      <p className="step-info-note">One missing wire is normal.</p>
      <div className="connector-grid" role="radiogroup" aria-label="Connector wiring pattern">
        {wiringOptions.map((conn) => {
          const isSelected = state.selections.connectorLetter === conn.letter;
          return (
            <button
              key={conn.letter}
              className={`connector-option ${isSelected ? 'selected' : ''}`}
              role="radio"
              aria-checked={isSelected}
              onClick={() => dispatch({ type: 'SET_CONNECTOR_LETTER', payload: conn.letter })}
            >
              <ConnectorDiagram letter={conn.letter} highlighted={isSelected} variant="wiring" />
            </button>
          );
        })}
        <button
          className={`connector-option connector-option-none ${state.selections.connectorLetter === 'none' ? 'selected' : ''}`}
          role="radio"
          aria-checked={state.selections.connectorLetter === 'none'}
          onClick={() => dispatch({ type: 'SET_CONNECTOR_LETTER', payload: 'none' })}
        >
          None of these match
        </button>
      </div>
      <details className="wiring-details">
        <summary>What do "Wire Side" and "Plug Side" mean?</summary>
        <p><strong>Wire side:</strong> wires coming from the car.<br /><strong>Plug side:</strong> the side that plugs into your camera.</p>
      </details>
    </div>
  );
}

function StepHDA({ state, dispatch }: StepProps) {
  const group = connectorData.groups.find((g) => g.id === state.selections.connectorGroup);
  if (group && !group.hdaDependent) {
    return (
      <div className="step-content">
        <h2 className="step-heading">No HDA check needed</h2>
        <p className="step-subtitle">
          Your connector works with all vehicles in this group. No extra check here.
        </p>
      </div>
    );
  }

  return (
    <div className="step-content">
      <h2 className="step-heading">Does your car have "Highway Driving Assist 2"?</h2>
      <p className="step-subtitle">
        If your car has "Lane Change Assist" from the factory, select Yes. Check your window sticker or Driver Assistance settings to confirm.
      </p>
      <SelectionGrid
        options={[
          { id: 'HDA2', label: 'Yes', description: 'My car has it' },
          { id: 'non-HDA2', label: 'No', description: "I don't, or I'm not sure" },
        ]}
        selected={state.selections.hdaLevel}
        onSelect={(id) => dispatch({ type: 'SET_HDA_LEVEL', payload: id as any })}
        columns={2}
      />
      <details className="wiring-details">
        <summary>Not sure how to check?</summary>
        <ul className="details-list">
          <li><strong>Car settings:</strong> Setup &gt; Driver Assistance &gt; Driving Convenience — if "Lane Change Assist" is listed, you have it</li>
          <li><strong>Window sticker:</strong> look for "HDA II"</li>
          <li><strong>Sold without HDA2 outside the US?</strong> Some of these cars are still wired like HDA2 cars. If the recommended harness fits but sunnypilot shows a relay malfunction, share a route on the <a href="https://community.sunnypilot.ai/c/vehicle-talk/hyundai-kia-genesis/11" target="_blank" rel="noopener noreferrer">sunnypilot community</a> before buying another harness</li>
          <li>Still unsure? Ask the <a href="https://community.sunnypilot.ai/c/vehicle-talk/hyundai-kia-genesis/11" target="_blank" rel="noopener noreferrer">sunnypilot community</a> with your model, year, and trim</li>
        </ul>
      </details>
    </div>
  );
}

function StepResult({ state, dispatch }: StepProps) {
  if (state.selections.connectorLetter === 'none') {
    return (
      <div className="step-content">
        <h2 className="step-heading">We couldn't find a match</h2>
        <p className="step-subtitle">Your connector may be a newer variant not yet in our database.</p>
        <div className="result-actions">
          <a
            href="https://community.sunnypilot.ai/c/vehicle-talk/hyundai-kia-genesis/11"
            target="_blank"
            rel="noopener noreferrer"
            className="result-buy-link"
          >
            Ask the community for help
          </a>
          <button className="result-restart" onClick={() => dispatch({ type: 'RESET' })} type="button">
            Start over
          </button>
        </div>
      </div>
    );
  }

  const connector = resolveHarness(state);
  const group = connectorData.groups.find((g) => g.id === state.selections.connectorGroup);

  if (!connector || !group) {
    return (
      <div className="step-content">
        <h2 className="step-heading">Something went wrong</h2>
        <p className="step-subtitle">We couldn't determine your harness. Please try again or ask for help.</p>
        <button className="result-restart" onClick={() => dispatch({ type: 'RESET' })} type="button">
          Start over
        </button>
      </div>
    );
  }

  const isFlip = !connector.exists;
  const substitute = isFlip
    ? group.connectors.find((c) => c.letter === connector.substituteFor)
    : null;
  const buyLetter = isFlip && substitute ? substitute.letter : connector.letter;

  return (
    <div className="step-content">
      <p className="result-label">Your Harness</p>
      <h2 className="result-harness-name">
        Hyundai {connector.letter}
      </h2>

      <ul className="result-notices">
        <li>Off by one wire is normal across models.</li>
        <li>Connector wiring can vary by region. Some markets swap the CAN bus pairs. If yours doesn't match, check the <a href="https://community.sunnypilot.ai/t/which-harness-do-i-need-for-my-hyundai-kia-or-genesis-vehicle/1088" target="_blank" rel="noopener noreferrer">sunnypilot community</a> for help.</li>
      </ul>

      {isFlip && (
        <div className="flip-notice">
          <p className="flip-notice-title">Harness {connector.letter} doesn't exist yet.</p>
          <p className="flip-notice-body">
            Buy Hyundai {connector.substituteFor} and flip the CAN bus pairs.{' '}
            {connector.flipGuideUrl && (
              <a href={connector.flipGuideUrl} target="_blank" rel="noopener noreferrer">
                See how →
              </a>
            )}
          </p>
        </div>
      )}

      <div className="result-card">
        <ConnectorDiagram
          letter={isFlip && substitute ? substitute.letter : connector.letter}
          highlighted
          variant="wiring"
        />

        <div className="result-details">
          {connector.notes && !isFlip && (
            <p className="result-note">{connector.notes}</p>
          )}
        </div>
      </div>

      <details className="wiring-details">
        <summary>More information</summary>
        <ul className="details-list">
          {(isFlip && substitute?.wiringDiagramUrl) ? (
            <li>
              <a href={substitute.wiringDiagramUrl} target="_blank" rel="noopener noreferrer">
                Wiring diagram for Hyundai {substitute.letter} (PDF)
              </a>
              {' '}— flip CAN bus pairs for {connector.letter}
            </li>
          ) : connector.wiringDiagramUrl && (
            <li>
              <a href={connector.wiringDiagramUrl} target="_blank" rel="noopener noreferrer">
                Wiring diagram (PDF)
              </a>
            </li>
          )}
          <li>
            <a href="https://community.sunnypilot.ai/t/which-harness-do-i-need-for-my-hyundai-kia-or-genesis-vehicle/1088" target="_blank" rel="noopener noreferrer">
              Which harness do I need?
            </a>
          </li>
          <li>
            <a href="https://community.sunnypilot.ai/t/how-to-flip-can-bus-pairs-on-hyundai-kia-genesis-camera-harness/2276" target="_blank" rel="noopener noreferrer">
              How to flip CAN bus pairs
            </a>
          </li>
          <li>
            <a href="https://community.sunnypilot.ai/t/will-openpilot-or-sunnypilot-work-on-my-hyundai-kia-genesis/472" target="_blank" rel="noopener noreferrer">
              Will sunnypilot work on my car?
            </a>
          </li>
          <li>
            <a href="https://github.com/commaai/openpilot/wiki/Hyundai-Kia-Genesis" target="_blank" rel="noopener noreferrer">
              openpilot wiki: HKG harnesses
            </a>
          </li>
        </ul>
      </details>

      <p className="result-disclaimer">
        This recommendation is based on your selections and may not account for all vehicle variants. Verify against your physical connector before buying.
      </p>

      <div className="result-cta">
        <p className="referral-tag">Referral link · comma four only</p>
        <a
          href={`https://comma.ai/shop/comma-four?ref=SUNNYPILOT&harness=${encodeURIComponent(`Hyundai ${buyLetter}`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="result-buy-link"
        >
          Get comma four, Hyundai {buyLetter} harness included
        </a>
        <p className="referral-mission">
          sunnypilot earns a referral reward from comma when you buy a comma four here. It goes to GPUs and RAM to train our own driving models.
        </p>
        <p className="referral-alt">
          Already have a comma device?{' '}
          <a
            href={`https://comma.ai/shop/car-harness?harness=Hyundai+${buyLetter}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buy the Hyundai {buyLetter} harness only
          </a>
          {' '}(no referral)
        </p>
        <p className="referral-disclosure">
          New comma customers only. Trading in a device?{' '}
          <a
            href={`https://comma.ai/shop/comma-four?harness=${encodeURIComponent(`Hyundai ${buyLetter}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buy without our referral
          </a>
          , since trade-in credit doesn't combine with it.
        </p>
        <button
          className="result-restart"
          onClick={() => dispatch({ type: 'RESET' })}
          type="button"
        >
          Start over
        </button>
      </div>
    </div>
  );
}
