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

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // Only take focus back if it is still inside the sheet; the reader may
      // have clicked elsewhere on the way out.
      if (returnTo.current instanceof HTMLElement && !document.activeElement?.closest('.sheet')) {
        return;
      }
      if (returnTo.current instanceof HTMLElement) returnTo.current.focus();
    };
  }, [open, onClose]);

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
