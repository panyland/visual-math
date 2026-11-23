/**
 * A wide sheet over the page, for the things a reader looks up rather than
 * adjusts.
 *
 * The key — what each mark means, what each symbol stands for — used to sit
 * under the controls in a 252px column, where its prose wrapped into hundreds
 * of pixels of narrow text and pushed everything else off screen. The same
 * words in a 760px sheet take roughly half the height and read far better, and
 * covering the plot for the moment you are reading the key costs nothing,
 * because you are reading the key.
 *
 * Dismissed by Escape, by the close button, or by clicking the scrim. Focus
 * moves to the close button on open and returns to whatever opened it on
 * close, so it can be used without a mouse.
 */

import { useEffect, useRef, type ReactNode } from 'react';

export interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Sheet({ open, title, onClose, children }: SheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<Element | null>(null);
  // Read through a ref so a new `onClose` each parent render does not re-run
  // the effect below, which would bounce focus out of the sheet and back.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // By now the sheet has left the DOM, so focus that was inside it has
      // fallen back to the body. Only then take it back; if the reader moved
      // focus somewhere real on the way out, leave it there.
      const active = document.activeElement;
      const lost = !active || active === document.body || active.closest('.sheet');
      if (lost && returnTo.current instanceof HTMLElement) returnTo.current.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <>
      <div className="sheet-scrim" onClick={onClose} aria-hidden="true" />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <span>{title}</span>
          <button type="button" className="link" ref={closeRef} onClick={onClose}>
            close
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </>
  );
}
