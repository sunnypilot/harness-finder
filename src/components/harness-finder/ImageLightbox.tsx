import { useEffect, useRef, type ReactNode } from 'react';

// A modal dialog, so Escape closes it and focus returns to the photo. A click anywhere closes it too.
export default function ImageLightbox({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="lightbox-overlay" onClick={() => dialog.current?.close()} onClose={onClose} aria-label="Enlarged image">
      {children}
      <button type="button" aria-label="Close enlarged image">×</button>
    </dialog>
  );
}
