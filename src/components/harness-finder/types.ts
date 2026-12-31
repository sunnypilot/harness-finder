export interface Step {
  id: number;
  title: string;
  description: string;
}

export type ConnectorColor = 'white' | 'black' | 'blue' | 'gray' | 'red' | 'other' | null;
export type HDALevel = 'HDA2' | 'non-HDA2' | 'unsure' | null;
/** Smaller plugs near the camera that owners mistake for the camera plug. */
export type Lookalike = 'mirror' | 'rain' | 'defog';

export interface Selections {
  connectorColor: ConnectorColor;
  connectorGroup: number | null;
  /** The picked plug. Red and black share a group. */
  connectorHousing: string | null;
  connectorLetter: string | null;
  hdaLevel: HDALevel;
}

export interface State {
  currentStep: number;
  selections: Selections;
  disclaimerAccepted: boolean;
  /** Which installed photo the camera plug step shows. */
  cameraExample: number;
  /** Set while the camera plug step explains a wrong pick. Back returns to where it was made. */
  lookalike: { id: Lookalike; fromStep: number; color: ConnectorColor } | null;
}

export type Action =
  | { type: 'SET_CAMERA_EXAMPLE'; payload: number }
  | { type: 'SET_COLOR'; payload: ConnectorColor }
  | { type: 'SET_PLUG'; group: number; housing: string }
  | { type: 'SET_CONNECTOR_LETTER'; payload: string | null }
  | { type: 'SET_HDA_LEVEL'; payload: HDALevel }
  | { type: 'ACCEPT_DISCLAIMER' }
  | { type: 'GO_TO_STEP'; step: number }
  // Return to the camera plug step, after picking a lookalike or to find the camera again.
  | { type: 'CHECK_PLUG'; payload: Lookalike | null }
  // Answer the color (4), notch (5) or wiring (6) step again.
  | { type: 'RECHECK'; step: 4 | 5 | 6 }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'RESET' };
