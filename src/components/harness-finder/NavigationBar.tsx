interface Props {
  onBack: () => void;
  onNext: () => void;
  /** On the result there is nothing next, so the bar offers to start over. */
  onReset?: () => void;
  canGoBack: boolean;
  canGoNext: boolean;
  nextLabel?: string;
}

export default function NavigationBar({ onBack, onNext, onReset, canGoBack, canGoNext, nextLabel = 'Next' }: Props) {
  return (
    <nav className="nav-bar" aria-label="Step navigation">
      {canGoBack ? (
        <button className="nav-back" onClick={onBack} type="button">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back
        </button>
      ) : (
        <span />
      )}
      {onReset ? (
        <button className="result-restart" onClick={onReset} type="button">
          Start over
        </button>
      ) : (
        <button
          className="nav-next"
          onClick={onNext}
          disabled={!canGoNext}
          type="button"
        >
          {nextLabel}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </nav>
  );
}
