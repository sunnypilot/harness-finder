import type { ReactNode } from 'react';

// Goes back to redo an earlier answer. Sits in a .help-actions row, often beside CommunityHelp.
export default function RedoButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12h-2" />
      </svg>
      {children}
    </button>
  );
}
