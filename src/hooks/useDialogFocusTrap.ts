import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';

export const MODAL_FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isVisibleElement(el: HTMLElement): boolean {
  return (
    el.isConnected &&
    el.getClientRects().length > 0 &&
    window.getComputedStyle(el).visibility !== 'hidden'
  );
}

interface UseDialogFocusTrapOptions {
  open: boolean;
  dialogRef: RefObject<HTMLDivElement | null>;
  initialFocusRef: RefObject<HTMLElement | null>;
  returnFocusRef?: MutableRefObject<HTMLElement | null>;
  onClose: () => void;
}

/**
 * Manages modal dialog keyboard focus: moves focus into `initialFocusRef` on open,
 * traps `Tab`/`Shift+Tab` inside `dialogRef`, closes on `Escape` (ignoring IME composition),
 * and restores focus to the triggering control on close.
 */
export function useDialogFocusTrap({
  open,
  dialogRef,
  initialFocusRef,
  returnFocusRef,
  onClose,
}: UseDialogFocusTrapOptions): void {
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const rafId = requestAnimationFrame(() => {
      initialFocusRef.current?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(MODAL_FOCUSABLE_SELECTOR),
        ).filter(isVisibleElement);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || active === first || !dialogRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !dialogRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      const candidate = returnFocusRef?.current;
      const prev =
        candidate && isVisibleElement(candidate)
          ? candidate
          : previousFocusRef.current;
      if (prev && isVisibleElement(prev)) {
        prev.focus();
      }
    };
  }, [open, dialogRef, initialFocusRef, returnFocusRef]);
}
