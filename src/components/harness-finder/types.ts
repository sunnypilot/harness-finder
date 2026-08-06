export interface Step {
  id: number;
  title: string;
  description: string;
}

export type ConnectorColor = 'white' | 'black' | 'blue' | 'gray' | 'other' | null;
export type HDALevel = 'HDA2' | 'non-HDA2' | null;

export interface Selections {
  connectorColor: ConnectorColor;
  connectorGroup: number | null;
  connectorLetter: string | null;
  hdaLevel: HDALevel;
}

export interface State {
  currentStep: number;
  selections: Selections;
  disclaimerAccepted: boolean;
}

export type Action =
  | { type: 'SET_COLOR'; payload: ConnectorColor }
  | { type: 'SET_CONNECTOR_GROUP'; payload: number }
  | { type: 'SET_CONNECTOR_LETTER'; payload: string | null }
  | { type: 'SET_HDA_LEVEL'; payload: HDALevel }
  | { type: 'ACCEPT_DISCLAIMER' }
  | { type: 'GO_TO_STEP'; step: number }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'RESET' };
