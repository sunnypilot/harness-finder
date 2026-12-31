import { useReducer, useState, useEffect, useRef } from 'react';
import type { State, Action, HDALevel, Step as StepType } from './types';
import SelectionGrid, { radioProps } from './SelectionGrid';
import NavigationBar from './NavigationBar';
import ImageLightbox from './ImageLightbox';
import InstalledCamera from './InstalledCamera';
import { Housing } from './ConnectorDiagram';
import { LookalikePlugs, WrongPlug, lookalikes, matchingLookalikes } from './Lookalikes';
import NotchComparison from './NotchComparison';
import WiringDiagram, { hasOptionalWire, WireCount, WireKey } from './WiringDiagram';
import { usePlugViewer, ViewSwitch } from './PlugViewer';
import { CommunityHelp, communityUrl } from './CommunityLinks';
import RedoButton from './RedoButton';
import StepResult from './ResultStep';
import connectorData from '../../data/connector-groups.json';
import { getHarnessOptions, housingsFor, resolveHarness, wiringOptions } from './resolveHarness';
import './harness-finder.css';

const STEPS: StepType[] = [
  { id: 0, title: 'Start', description: "Let's find your harness" },
  { id: 1, title: 'Notice', description: 'Before you begin' },
  { id: 2, title: 'Camera Cover', description: 'Remove the camera cover' },
  { id: 3, title: 'Camera plug', description: 'Find the camera plug' },
  { id: 4, title: 'Color', description: 'Identify connector color' },
  { id: 5, title: 'Notch Pattern', description: 'Match the notch pattern' },
  { id: 6, title: 'Wiring', description: 'Confirm the wiring pattern' },
  { id: 7, title: 'HDA Level', description: 'Select your HDA level' },
  { id: 8, title: 'Result', description: 'Your recommended harness' },
];

const BREADCRUMB_STEPS = STEPS.filter(s => s.id >= 2);
const STEPS_WITHOUT_HDA = BREADCRUMB_STEPS.filter(s => s.id !== 7);

const initialState: State = {
  currentStep: 0,
  disclaimerAccepted: false,
  cameraExample: 0,
  lookalike: null,
  selections: {
    connectorColor: null,
    connectorGroup: null,
    connectorHousing: null,
    connectorLetter: null,
    hdaLevel: null,
  },
};

function selectedGroup(state: State) {
  return connectorData.groups.find((g) => g.id === state.selections.connectorGroup);
}

// Only some housings are wired differently for HDA2. The rest skip that step.
function skipsHDA(state: State) {
  return selectedGroup(state)?.hdaDependent === false;
}

// Changing an answer clears the answers that were based on it.
function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_CAMERA_EXAMPLE':
      return { ...state, cameraExample: action.payload };
    case 'SET_COLOR':
      if (state.selections.connectorColor === action.payload) return state;
      return { ...state, selections: { ...initialState.selections, connectorColor: action.payload } };
    case 'SET_PLUG':
      if (state.selections.connectorHousing === action.housing) return state;
      return {
        ...state,
        selections: {
          ...initialState.selections,
          connectorColor: state.selections.connectorColor,
          connectorGroup: action.group,
          connectorHousing: action.housing,
        },
      };
    case 'SET_CONNECTOR_LETTER':
      if (state.selections.connectorLetter === action.payload) return state;
      return { ...state, selections: { ...state.selections, connectorLetter: action.payload, hdaLevel: null } };
    case 'SET_HDA_LEVEL':
      return { ...state, selections: { ...state.selections, hdaLevel: action.payload } };
    case 'ACCEPT_DISCLAIMER':
      return { ...state, disclaimerAccepted: !state.disclaimerAccepted };
    case 'GO_TO_STEP':
      return { ...state, currentStep: action.step, lookalike: null };
    case 'CHECK_PLUG':
      return {
        ...state,
        currentStep: 3,
        selections: initialState.selections,
        lookalike: action.payload && { id: action.payload, fromStep: state.currentStep, color: state.selections.connectorColor },
      };
    case 'RECHECK': {
      const { connectorColor } = state.selections;
      const group = action.step > 5 ? selectedGroup(state) : undefined;
      // Red leads to one shape and one wire pattern, so checking either again opens the other colors.
      const color = connectorColor === 'red' ? 'other' : connectorColor;
      return {
        ...state,
        currentStep: action.step,
        lookalike: null,
        selections: {
          ...initialState.selections,
          connectorColor: action.step > 4 ? color : null,
          connectorGroup: group?.id ?? null,
          connectorHousing: group?.housing ?? null,
        },
      };
    }
    case 'NEXT':
      return {
        ...state,
        currentStep: state.currentStep === 6 && skipsHDA(state) ? 8 : Math.min(state.currentStep + 1, STEPS.length - 1),
        lookalike: null,
      };
    case 'BACK':
      // After a wrong pick, go back to where it was made.
      if (state.lookalike) {
        return {
          ...state,
          currentStep: state.lookalike.fromStep,
          lookalike: null,
          selections: { ...initialState.selections, connectorColor: state.lookalike.color },
        };
      }
      return { ...state, currentStep: state.currentStep === 8 && skipsHDA(state) ? 6 : Math.max(state.currentStep - 1, 0) };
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
    case 6: return getHarnessOptions(state) !== null;
    case 7: return state.selections.hdaLevel === 'unsure' || resolveHarness(state) !== null;
    default: return false;
  }
}

function focusHeading(content: Element | null) {
  const heading = content?.querySelector<HTMLElement>('[role="region"], h2');
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

export default function HarnessFinder() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const steps = skipsHDA(state) ? STEPS_WITHOUT_HDA : BREADCRUMB_STEPS;
  // A housing with one wire pattern has nothing to choose. Continuing confirms it.
  const onlyWiring = state.currentStep === 6 ? singleWiring(state) : undefined;

  // Start each step at the top, with keyboard and screen reader focus on its heading.
  // The “Not sure” result is a labelled region instead, because its heading changes with the search.
  const content = useRef<HTMLDivElement>(null);
  const shownStep = useRef(state.currentStep);
  useEffect(() => {
    if (shownStep.current === state.currentStep) return;
    shownStep.current = state.currentStep;
    window.scrollTo(0, 0);
    focusHeading(content.current);
  }, [state.currentStep]);

  return (
    <div className="harness-finder">
      <div className="hf-content">
        {state.currentStep > 1 && <nav className="breadcrumb-stepper" aria-label="Progress">
          <span className="breadcrumb-mobile">
            Step {steps.findIndex(step => step.id === state.currentStep) + 1} of {steps.length} — {STEPS[state.currentStep].title}
          </span>
          <span className="breadcrumb-desktop">
            {steps.map((step, i) => {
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
                  {i < steps.length - 1 && (
                    <span className="breadcrumb-sep" aria-hidden="true">›</span>
                  )}
                </span>
              );
            })}
          </span>
        </nav>}

        <div className="hf-content-inner" ref={content}>
          <StepContent state={state} dispatch={dispatch} />

          {state.currentStep > 1 && (
            <NavigationBar
              nextLabel={state.lookalike ? 'Try again' : onlyWiring ? 'It matches' : 'Next'}
              onBack={() => dispatch({ type: 'BACK' })}
              onNext={() => {
                if (onlyWiring) dispatch({ type: 'SET_CONNECTOR_LETTER', payload: onlyWiring.letter });
                dispatch({ type: 'NEXT' });
              }}
              onReset={state.currentStep === 8 ? () => dispatch({ type: 'RESET' }) : undefined}
              canGoBack={state.currentStep > 0}
              canGoNext={!!onlyWiring || canAdvance(state)}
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
    case 2: return <StepCameraRemoval />;
    case 3: return <StepCameraPlug state={state} dispatch={dispatch} />;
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
      <h2 className="step-heading">Find your Hyundai, Kia or Genesis harness</h2>
      <ul className="welcome-checklist">
        <li>You’ll need access to the rearview mirror area</li>
        <li>Takes a few minutes</li>
        <li>We’ll help you find the right plug</li>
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
          <li>Wiring can vary by model year, trim and region. Check the plug and wire positions before buying.</li>
          <li>Unsure? Ask the <a href={communityUrl} target="_blank" rel="noopener noreferrer">sunnypilot community</a> for help.</li>
          <li>sunnypilot and its contributors are not responsible for incorrect purchases or compatibility issues.</li>
        </ul>
      </div>
      <label className="disclaimer-checkbox">
        <input
          type="checkbox"
          checked={state.disclaimerAccepted}
          onChange={() => dispatch({ type: 'ACCEPT_DISCLAIMER' })}
        />
        <span>I understand fit isn’t guaranteed</span>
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

function ZoomableImage({ src, alt }: { src: string; alt: string }) {
  const [enlarged, setEnlarged] = useState(false);
  return (
    <>
      <button type="button" className="zoomable" onClick={() => setEnlarged(true)} aria-label={`Enlarge photo. ${alt}`}>
        <img src={src} alt={alt} />
      </button>
      {enlarged && (
        <ImageLightbox onClose={() => setEnlarged(false)}>
          <img src={src} alt={alt} className="lightbox-image" />
        </ImageLightbox>
      )}
    </>
  );
}

const coverPhotos = [
  { image: 'trim-cover', caption: 'Start here', alt: 'Camera cover behind the rearview mirror' },
  { image: 'trim-pull', caption: 'Unclip the small trim', alt: 'Small trim lifting away from the wider cover' },
  { image: 'trim-remove-1', caption: 'Pull the wide cover down', alt: 'Hands pulling the wider cover down around the mirror stem' },
  { image: 'trim-remove-2', caption: 'Check the clips', alt: 'The removed cover with an arrow pointing to a retaining clip' },
];

function StepCameraRemoval() {
  return (
    <div className="step-content">
      <h2 className="step-heading">Remove the camera cover</h2>
      <p className="step-hint">
        Covers vary by car. Check your service manual for power and trim precautions first.
      </p>
      <div className="instructional-images">
        {coverPhotos.map(({ image, caption, alt }) => (
          <figure key={image}>
            <ZoomableImage src={`/images/setup/${image}.jpg`} alt={alt} />
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function StepCameraPlug({ state, dispatch }: StepProps) {
  return (
    <div className="step-content">
      {state.lookalike ? (
        <WrongPlug id={state.lookalike.id} onRetry={() => dispatch({ type: 'NEXT' })} />
      ) : (
        <>
          <h2 className="step-heading">Find the silver metal box (LKAS&nbsp;camera&nbsp;unit)</h2>
          <p className="step-subtitle">Look behind the mirror for the LKAS unit’s 12-hole plug.</p>
          <img className="lkas-reference" src="/images/connectors/3d/camera-angle.webp"
            width="158" height="80" alt="Silver LKAS camera unit with a rectangular socket on one edge" />
        </>
      )}
      <InstalledCamera index={state.cameraExample}
        onSelect={(payload) => dispatch({ type: 'SET_CAMERA_EXAMPLE', payload })} />
      <p className="step-hint">
        Unplug only that cable. Leave the LKAS unit mounted.{' '}
        <span>Unsure? <CommunityHelp /></span>
      </p>
    </div>
  );
}

function StepColor({ state, dispatch }: StepProps) {
  const colors = [
    { id: 'white', label: 'White' },
    { id: 'black', label: 'Black' },
    { id: 'blue', label: 'Blue' },
    { id: 'gray', label: 'Gray' },
    { id: 'red', label: 'Red' },
  ] as const;
  const selected = state.selections.connectorColor;

  return (
    <div className="step-content">
      <h2 className="step-heading">What color is the plug from the LKAS unit?</h2>
      <p className="step-subtitle">The plug should have 12 holes across two rows.</p>
      <div className="color-selector" role="radiogroup" aria-label="Connector color">
        {colors.map((color, index) => (
          <button
            key={color.id}
            className={`color-chip ${selected === color.id ? 'selected' : ''}`}
            {...radioProps(color.id, selected, index)}
            onClick={() => dispatch({ type: 'SET_COLOR', payload: color.id })}
          >
            <Housing name={`compact-${color.id}`} view="angle" />
            {color.label}
          </button>
        ))}
        <button
          className={`color-chip color-unsure ${selected === 'other' ? 'selected' : ''}`}
          {...radioProps('other', selected, colors.length)}
          onClick={() => dispatch({ type: 'SET_COLOR', payload: 'other' })}
        >
          Not sure <span>·</span> Show all colors
        </button>
      </div>
      <LookalikePlugs color={selected} onPick={(id) => dispatch({ type: 'CHECK_PLUG', payload: id })} />
    </div>
  );
}

function StepNotchMatch({ state, dispatch }: StepProps) {
  const viewer = usePlugViewer('notch');
  const flat = viewer.view === 'flat';
  const color = state.selections.connectorColor;
  const plugs = connectorData.groups.flatMap((group) => housingsFor(group, color).map((housing) => ({ group, housing })));

  return (
    <div className="step-content notch-step">
      <h2 className="step-heading">Match the notch pattern</h2>
      <p className="step-subtitle">Latch up. Compare the top edge.{viewer.renderer !== null && !flat && ' Drag to rotate.'}</p>
      <div className="notch-toolbar">
        <ViewSwitch viewer={viewer} />
        {color !== 'other' && (
          <button type="button" className="guide-link" onClick={event => {
            // The button goes away, so move focus off it first.
            focusHeading(event.currentTarget.closest('.step-content'));
            dispatch({ type: 'SET_COLOR', payload: 'other' });
          }}>
            Show all colors
          </button>
        )}
      </div>
      <div className={`connector-grid notch-grid ${flat ? 'flat' : ''}`}>
        <div role="radiogroup" aria-label="Connector notch pattern">
          {plugs.map(({ group, housing }, index) => {
            const isSelected = state.selections.connectorHousing === housing;
            return (
              <button
                key={housing}
                className={`connector-option ${isSelected ? 'selected' : ''}`}
                {...radioProps(housing, state.selections.connectorHousing, index)}
                onClick={() => dispatch({ type: 'SET_PLUG', group: group.id, housing })}
              >
                <NotchComparison housing={housing} viewer={viewer} />
                <span>
                  <strong>{group.notchDescription}</strong>
                  <span className="connector-option-desc">{group.connectors[0].pinCols === 8 ? '4 above, 8 below' : '2 rows of 6'}</span>
                </span>
              </button>
            );
          })}
        </div>
        {/* The other plugs under the cover turn up here too, so a wrong pick is caught. */}
        {matchingLookalikes(color).map((id) => (
          <button
            key={id}
            type="button"
            className="connector-option lookalike"
            onClick={() => dispatch({ type: 'CHECK_PLUG', payload: id })}
          >
            <NotchComparison housing={id} viewer={viewer} />
            <span>
              <strong>{lookalikes[id].shape}</strong>
              <span className="connector-option-desc">{lookalikes[id].pattern}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="guide-links">
        <button type="button" className="guide-link" onClick={() => dispatch({ type: 'RECHECK', step: 4 })}>
          Check another color
        </button>
        <button type="button" className="guide-link" onClick={() => dispatch({ type: 'CHECK_PLUG', payload: null })}>
          Find the LKAS unit
        </button>
      </div>
    </div>
  );
}

function singleWiring(state: State) {
  const group = selectedGroup(state);
  const options = group ? wiringOptions(group, state.selections.connectorHousing) : [];
  return options.length === 1 ? options[0] : undefined;
}

function StepWiring({ state, dispatch }: StepProps) {
  const group = selectedGroup(state);
  const viewer = usePlugViewer();

  if (!group) {
    return (
      <div className="step-content">
        <h2 className="step-heading">Something went wrong</h2>
        <p className="step-subtitle">Could not find your connector group. Please go back and try again.</p>
      </div>
    );
  }

  const housing = state.selections.connectorHousing ?? group.housing;
  const wirings = wiringOptions(group, housing);
  const single = singleWiring(state);
  const optional = wirings.some((conn) => hasOptionalWire(conn.letter));

  return (
    <div className="step-content wiring-step">
      <h2 className="step-heading">{single ? 'Does your wiring match?' : 'Match the wire pattern'}</h2>
      <p className="step-subtitle">With the latch on top, compare which slots have wires. Wire colors can vary.</p>
      <div className="wire-toolbar">
        <ViewSwitch viewer={viewer} />
        <WireKey optional={optional} />
      </div>
      {single ? (
        <div className="wire-confirm">
          <WiringDiagram housing={housing} letter={single.letter} viewer={viewer} />
          <WireCount letter={single.letter} />
        </div>
      ) : (
        <div
          className={`connector-grid wire-grid ${viewer.view === 'flat' ? 'flat' : ''}`}
          role="radiogroup"
          aria-label="Connector wiring pattern"
        >
          {wirings.map((conn, index) => {
            const isSelected = state.selections.connectorLetter === conn.letter;
            return (
              <button
                key={conn.letter}
                className={`connector-option wire-option ${isSelected ? 'selected' : ''}`}
                {...radioProps(conn.letter, state.selections.connectorLetter, index)}
                onClick={() => dispatch({ type: 'SET_CONNECTOR_LETTER', payload: conn.letter })}
              >
                <WiringDiagram housing={housing} letter={conn.letter} viewer={viewer} />
                <WireCount letter={conn.letter} />
              </button>
            );
          })}
        </div>
      )}
      <p className="step-hint wire-hint">
        {!single && !optional && <><span>Pick the closest match.</span>{' '}</>}
        <span>It’s OK if {optional ? 'the slot marked “?” is empty' : 'one wire is missing'}.</span>
      </p>
      <div className="help-actions">
        <RedoButton onClick={() => dispatch({ type: 'RECHECK', step: 5 })}>Try another plug shape</RedoButton>
        <CommunityHelp />
      </div>
    </div>
  );
}

function StepHDA({ state, dispatch }: StepProps) {
  // “Not sure” compares the HDA2 layout when a car is listed with it.
  const hasHDA2Layout = !!getHarnessOptions(state)?.hda2;

  return (
    <div className="step-content hda-step">
      <h2 className="step-heading">Does your car have Highway Driving Assist 2?</h2>
      <SelectionGrid
        label="Highway Driving Assist 2"
        options={[
          { id: 'HDA2', label: 'Yes', description: 'HDA2 or HDA II' },
          { id: 'non-HDA2', label: 'No', description: 'HDA1 or no HDA' },
          { id: 'unsure', label: 'Not sure', description: hasHDA2Layout ? 'Compare both layouts' : 'Check vehicle examples' },
        ]}
        selected={state.selections.hdaLevel}
        onSelect={(id) => dispatch({ type: 'SET_HDA_LEVEL', payload: id as HDALevel })}
      />
      <section className="hda-help">
        <h3>How can I check?</h3>
        <ul className="details-list">
          <li>Look for <strong>HDA&nbsp;II</strong> or <strong>Highway Driving Assist&nbsp;2</strong> on the window sticker or equipment list.</li>
          <li>In the car’s settings, open Driver Assistance → Driving Convenience and look for <strong>Highway Lane Change Assist</strong>.</li>
          <li><strong>Sold without HDA2 outside the US?</strong> Some of these cars are still wired like HDA2 cars. If the recommended harness fits but sunnypilot shows a relay malfunction, share a route on the <a href={communityUrl} target="_blank" rel="noopener noreferrer">sunnypilot community</a> before buying another harness.</li>
        </ul>
      </section>
    </div>
  );
}
