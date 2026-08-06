interface Props {
  letter: string;
  highlighted?: boolean;
  variant?: 'full' | 'notch' | 'wiring';
}

const VARIANT_DIR: Record<string, string> = {
  full: 'connectors',
  notch: 'connectors/notch',
  wiring: 'connectors/wiring',
};

const VARIANT_ALT: Record<string, string> = {
  full: 'plug side and wire side views with notch positions marked',
  notch: 'plug side view showing notch positions',
  wiring: 'wire side and plug side views showing wire positions',
};

export default function ConnectorDiagram({ letter, highlighted, variant = 'full' }: Props) {
  return (
    <img
      src={`/images/${VARIANT_DIR[variant]}/hyundai-${letter.toLowerCase()}.png`}
      alt={`Hyundai ${letter} connector — ${VARIANT_ALT[variant]}`}
      className={`connector-diagram ${highlighted ? 'highlighted' : ''}`}
    />
  );
}
