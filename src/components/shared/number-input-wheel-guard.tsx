"use client";

import { useEffect } from "react";

/**
 * Stops number boxes changing when the page is scrolled over them.
 *
 * A browser changes a focused <input type="number"> by one step for every
 * wheel tick over it, so scrolling past "Hold for days" or a price silently
 * altered the value. When the wheel turns over the focused number box, the
 * box loses focus: the value stays as typed and the page scrolls as expected.
 */
export function NumberInputWheelGuard() {
  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === "number" &&
        target === document.activeElement
      ) {
        target.blur();
      }
    };

    // Capture phase, passive: runs before the browser applies the step and
    // never blocks scrolling.
    document.addEventListener("wheel", handleWheel, { capture: true, passive: true });
    return () => document.removeEventListener("wheel", handleWheel, { capture: true });
  }, []);

  return null;
}
