"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function visibleFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.getClientRects().length > 0,
  );
}

export function useFocusTrap(
  containerRef: React.RefObject<HTMLElement | null>,
  isActive: boolean,
  onEscape?: () => void,
) {
  // The newest onEscape is kept in a ref, so a parent passing a new function on
  // every render doesn't restart the trap (which would steal focus mid-typing).
  const escapeRef = useRef(onEscape);
  useEffect(() => {
    escapeRef.current = onEscape;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!isActive || !container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // Only move focus in if it isn't already inside (a panel may place it itself).
    if (!container.contains(document.activeElement)) {
      visibleFocusables(container)[0]?.focus();
    }

    /*
     * Escape is listened for on the document, not just the panel: if focus has
     * slipped out of the dialog (a click on the backdrop, a toast, the page
     * behind), Escape should still close it. Only the topmost open dialog
     * answers, so a confirm opened over another dialog closes on its own.
     */
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // An open dropdown (such as the vehicle search) closes itself first.
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.getAttribute("aria-expanded") === "true") return;
      const dialogs = document.querySelectorAll(
        '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]',
      );
      const topmost = dialogs[dialogs.length - 1];
      if (topmost && topmost !== container && !container.contains(topmost)) return;
      event.preventDefault();
      escapeRef.current?.();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const focusables = visibleFocusables(container);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!container.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      container.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("keydown", handleEscape);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [isActive, containerRef]);
}
