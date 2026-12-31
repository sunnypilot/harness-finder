import type { KeyboardEvent } from 'react';

interface Option {
  id: string;
  label: string;
  description?: string;
}

interface Props {
  label: string;
  options: Option[];
  selected: string | null;
  onSelect: (id: string) => void;
  columns?: 2 | 3;
}

// Arrow keys move through a radio group and select as they go.
function moveRadio(event: KeyboardEvent<HTMLButtonElement>) {
  const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1
    : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
  if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
  const group = event.currentTarget.closest('[role="radiogroup"]');
  if (!group) return;
  event.preventDefault();
  const options = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role="radio"]:enabled'));
  const index = options.indexOf(event.currentTarget);
  const next = options[(index + direction + options.length) % options.length];
  next.focus();
  next.click();
}

// Props for a button in a radio group. The group has one Tab stop: the selected option, or the first.
export function radioProps(value: string | number, selected: string | number | null, index: number) {
  return {
    role: 'radio',
    'aria-checked': value === selected,
    tabIndex: (selected === null ? index === 0 : value === selected) ? 0 : -1,
    onKeyDown: moveRadio,
  };
}

export default function SelectionGrid({ label, options, selected, onSelect, columns = 3 }: Props) {
  return (
    <div
      className={`selection-grid cols-${columns}`}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option, index) => {
        const isSelected = selected === option.id;
        return (
          <button
            key={option.id}
            className={`selection-card ${isSelected ? 'selected' : ''}`}
            {...radioProps(option.id, selected, index)}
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
