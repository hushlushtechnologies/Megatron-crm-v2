"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarClock,
  Car,
  Handshake,
  Loader2,
  Search,
  Target,
  Ticket,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Input } from "@/src/components/ui/input";
import { IconButton } from "@/src/components/ui/icon-button";
import { cn } from "@/src/lib/utils/cn";
import { globalSearchAction } from "@/app/admin/search-actions";
import type { GlobalSearchGroupKey, GlobalSearchResult } from "@/src/lib/types/global-search";

/*
| Top-bar search. Typing (2+ characters) searches customers, leads, inventory,
| test drives, deals and reservations at once and shows a few matches per
| module. Arrow keys move, Enter opens, Escape closes. Ctrl/Cmd+K or "/"
| focuses the box from anywhere.
*/

const DEBOUNCE_MS = 250;
const MIN_LENGTH = 2;

const GROUP_ICONS: Record<GlobalSearchGroupKey, LucideIcon> = {
  customers: Users,
  leads: Target,
  inventory: Car,
  "test-drives": CalendarClock,
  sales: Handshake,
  reservations: Ticket,
};

function useGlobalSearch() {
  const [term, setTerm] = useState("");
  const [result, setResult] = useState<GlobalSearchResult | null>(null);
  /** The term whose search failed, so a failure never sticks to a newer term. */
  const [failedTerm, setFailedTerm] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const latest = useRef("");

  useEffect(() => {
    const trimmed = term.trim();
    latest.current = trimmed;

    if (trimmed.length < MIN_LENGTH) return;

    const timer = window.setTimeout(() => {
      startTransition(async () => {
        try {
          const next = await globalSearchAction(trimmed);
          // Ignore an answer that arrives after the person has typed something else.
          if (latest.current === trimmed) {
            setResult(next);
            setFailedTerm(null);
          }
        } catch (error) {
          console.error("Global search failed:", error);
          if (latest.current === trimmed) setFailedTerm(trimmed);
        }
      });
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [term]);

  return { term, setTerm, result, failed: failedTerm !== null && failedTerm === term.trim(), isPending };
}

interface ResultsPanelProps {
  term: string;
  result: GlobalSearchResult | null;
  failed: boolean;
  isPending: boolean;
  activeIndex: number;
  onHover: (index: number) => void;
  onOpen: (href: string) => void;
  listId: string;
}

function ResultsPanel({
  term,
  result,
  failed,
  isPending,
  activeIndex,
  onHover,
  onOpen,
  listId,
}: ResultsPanelProps) {
  const trimmed = term.trim();

  if (trimmed.length < MIN_LENGTH) {
    return <p className="text-text-subtle px-4 py-3 text-xs">Type at least 2 characters to search.</p>;
  }

  if (failed) {
    return (
      <p className="text-text-subtle px-4 py-3 text-xs">
        Search didn&apos;t work just now. Please try again.
      </p>
    );
  }

  if (!result || result.term !== trimmed) {
    return (
      <p className="text-text-subtle flex items-center gap-2 px-4 py-3 text-xs">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        Searching…
      </p>
    );
  }

  if (result.groups.length === 0) {
    return (
      <p className="text-text-subtle px-4 py-3 text-xs">
        Nothing matches &ldquo;{trimmed}&rdquo;. Try a name, phone number, stock ID or reference number.
      </p>
    );
  }

  const starts = result.groups.reduce<number[]>((acc, group, i) => {
    acc.push(i === 0 ? 0 : acc[i - 1] + result.groups[i - 1].items.length);
    return acc;
  }, []);

  return (
    <div role="listbox" id={listId} aria-label="Search results" className="max-h-[70vh] overflow-y-auto py-1">
      {result.groups.map((group, groupIndex) => {
        const Icon = GROUP_ICONS[group.key];
        return (
          <div key={group.key} role="group" aria-label={group.label} className="py-1">
            <div className="text-text-subtle flex items-center justify-between px-4 pt-2 pb-1 text-[11px] font-medium tracking-wide uppercase">
              <span className="flex items-center gap-1.5">
                <Icon className="size-3.5" aria-hidden="true" />
                {group.label}
              </span>
              <button
                type="button"
                className="hover:text-primary-text normal-case"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onOpen(group.viewAllHref)}
              >
                View all
              </button>
            </div>
            {group.items.map((item, i) => {
              const itemIndex = starts[groupIndex] + i;
              const active = itemIndex === activeIndex;
              return (
                <div
                  key={`${group.key}-${item.id}`}
                  id={`${listId}-${itemIndex}`}
                  role="option"
                  aria-selected={active}
                  className={cn(
                    "mx-1 cursor-pointer rounded-md px-3 py-2",
                    active ? "bg-primary/10" : "hover:bg-primary/5",
                  )}
                  onMouseEnter={() => onHover(itemIndex)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onOpen(item.href)}
                >
                  <p className="text-text-primary truncate text-sm">{item.title}</p>
                  {item.subtitle && <p className="text-text-subtle truncate text-xs">{item.subtitle}</p>}
                </div>
              );
            })}
          </div>
        );
      })}
      {result.partial && (
        <p className="text-text-subtle px-4 pt-1 pb-2 text-[11px]">
          Some modules couldn&apos;t be searched just now.
        </p>
      )}
      {isPending && <span className="sr-only">Updating results</span>}
    </div>
  );
}

function SearchBox({ autoFocus, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const { term, setTerm, result, failed, isPending } = useGlobalSearch();
  const [open, setOpen] = useState(false);
  /** The highlighted row, tied to the results it was chosen in so new results start unhighlighted. */
  const [active, setActive] = useState<{ term: string | null; index: number }>({ term: null, index: -1 });
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listId = "global-search-results";

  const hrefs = useMemo(
    () => (result ? result.groups.flatMap((group) => group.items.map((item) => item.href)) : []),
    [result],
  );

  const activeIndex = result && active.term === result.term ? active.index : -1;
  const setActiveIndex = (update: number | ((current: number) => number)) =>
    setActive({
      term: result?.term ?? null,
      index: typeof update === "function" ? update(activeIndex) : update,
    });

  // Ctrl/Cmd+K or "/" focuses the box from anywhere (not while typing elsewhere).
  useEffect(() => {
    if (onDone) return; // the mobile dialog focuses itself
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.key === "k" && (event.ctrlKey || event.metaKey)) || (event.key === "/" && !typing)) {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const openHref = useCallback(
    (href: string) => {
      setOpen(false);
      setTerm("");
      inputRef.current?.blur();
      onDone?.();
      router.push(href);
    },
    [router, setTerm, onDone],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      if (term) setTerm("");
      else {
        setOpen(false);
        inputRef.current?.blur();
        onDone?.();
      }
      return;
    }
    if (!hrefs.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % hrefs.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i <= 0 ? hrefs.length - 1 : i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      openHref(hrefs[activeIndex >= 0 ? activeIndex : 0]);
    }
  };

  const showPanel = open && term.trim().length > 0;

  return (
    <div ref={wrapperRef} className="relative w-full">
      <Input
        ref={inputRef}
        autoFocus={autoFocus}
        aria-label="Global search"
        placeholder="Search anything..."
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={showPanel ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        value={term}
        onChange={(event) => {
          setTerm(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        leftIcon={
          isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="size-4" aria-hidden="true" />
          )
        }
      />
      {showPanel && (
        <div className="glass-panel border-border absolute top-full right-0 left-0 z-[70] mt-2 min-w-[22rem] overflow-hidden rounded-lg border shadow-xl md:left-auto md:w-[26rem]">
          <ResultsPanel
            term={term}
            result={result}
            failed={failed}
            isPending={isPending}
            activeIndex={activeIndex}
            onHover={setActiveIndex}
            onOpen={openHref}
            listId={listId}
          />
        </div>
      )}
    </div>
  );
}

export function GlobalSearch() {
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <>
      <div className="hidden w-64 md:block">
        <SearchBox />
      </div>

      <IconButton
        aria-label="Open search"
        variant="ghost"
        className="md:hidden"
        onClick={() => setIsMobileOpen(true)}
      >
        <Search className="size-4" />
      </IconButton>

      <AnimatePresence>
        {isMobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            className="glass-panel fixed inset-x-3 top-3 z-[60] flex items-start gap-2 p-3 md:hidden"
          >
            <div className="flex-1">
              <SearchBox autoFocus onDone={() => setIsMobileOpen(false)} />
            </div>
            <IconButton aria-label="Close search" variant="ghost" onClick={() => setIsMobileOpen(false)}>
              <X className="size-4" />
            </IconButton>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
