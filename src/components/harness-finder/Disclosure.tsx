import { useState, type ReactNode } from 'react';

// A collapsible section that starts open, except on phones, where a short page matters more.
export default function Disclosure({ summary, children, className = '' }: { summary: string; children: ReactNode; className?: string }) {
  const [open] = useState(() => window.matchMedia('(min-width: 641px)').matches);
  return (
    <details className={`wiring-details ${className}`} open={open}>
      <summary>{summary}</summary>
      {children}
    </details>
  );
}
