interface Option {
  id: string;
  label: string;
  description?: string;
}

interface Props {
  options: Option[];
  selected: string | null;
  onSelect: (id: string) => void;
  columns?: 2 | 3;
}

export default function SelectionGrid({ options, selected, onSelect, columns = 3 }: Props) {
  return (
    <div
      className={`selection-grid cols-${columns}`}
      role="radiogroup"
    >
      {options.map((option) => {
        const isSelected = selected === option.id;
        return (
          <button
            key={option.id}
            className={`selection-card ${isSelected ? 'selected' : ''}`}
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(option.id)}
          >
            <span className="selection-card-label">{option.label}</span>
            {option.description && (
              <span className="selection-card-desc">{option.description}</span>
            )}
            {isSelected && (
              <span className="selection-check" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="8" fill="var(--color-accent)" />
                  <path d="M4.5 8L7 10.5L11.5 5.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
