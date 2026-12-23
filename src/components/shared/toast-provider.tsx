"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/src/hooks/use-theme";

export function ToastProvider() {
  const { theme } = useTheme();
  /*
   * Top centre, over the header bar. Bottom right sat on top of the Save /
   * Move buttons that forms and dialogs put in their footers, and top right
   * covered page actions (Edit, Move Stage). The header's middle holds only
   * the search box, which a toast can briefly cover without blocking a task.
   */
  return (
    <Toaster
      theme={theme}
      position="top-center"
      offset={{ top: 16 }}
      mobileOffset={{ top: 12, left: 12, right: 12 }}
      richColors
      closeButton
    />
  );
}
