import { formatDay, formatTime, toDubaiIsoDate } from "@/src/lib/utils/test-drive-format";
import type { CheckInWindowState } from "@/src/lib/types/test-drive";

export const DEFAULT_CHECK_IN_OPENS_MINUTES = 60;

interface WindowInput {
  nowMs: number;
  startIso: string;
  endIso: string;
  /** How many minutes before the start check-in opens. A showroom setting. */
  opensBeforeMinutes: number;
}

/**
 * Whether a customer can be checked in right now. Open from a set time before
 * the start until the appointment ends. The database applies the same rule,
 * so this can never disagree with what it will accept.
 */
export function getCheckInWindow({
  nowMs,
  startIso,
  endIso,
  opensBeforeMinutes,
}: WindowInput): CheckInWindowState {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const opensAtMs = startMs - opensBeforeMinutes * 60_000;

  if (nowMs < opensAtMs) return { state: "too_early", opensAtIso: new Date(opensAtMs).toISOString() };
  if (nowMs > endMs) return { state: "ended" };
  return { state: "open", late: nowMs > startMs };
}

/**
 * When check-in opens, with the day: "today at 10:00", "tomorrow at 10:00" or
 * "on Fri 18 Dec at 10:00". The time alone read as today for a booking days away.
 */
export function describeOpensAt(opensAtIso: string, nowMs: number = Date.now()): string {
  const time = formatTime(opensAtIso);
  const opensDay = toDubaiIsoDate(opensAtIso);
  if (opensDay === toDubaiIsoDate(new Date(nowMs))) return `today at ${time}`;
  if (opensDay === toDubaiIsoDate(new Date(nowMs + 24 * 60 * 60_000))) return `tomorrow at ${time}`;
  return `on ${formatDay(opensAtIso)} at ${time}`;
}

/** The sentence a person reads, and whether check-in can go ahead. */
export function describeCheckInWindow(
  window: CheckInWindowState,
  nowMs: number = Date.now(),
): { ok: boolean; text: string } {
  switch (window.state) {
    case "too_early":
      return { ok: false, text: `Check-in opens ${describeOpensAt(window.opensAtIso, nowMs)}.` };
    case "ended":
      return {
        ok: false,
        text: "This appointment has ended, so the customer can no longer be checked in. Reschedule it, or mark it as a no show.",
      };
    case "open":
      return {
        ok: true,
        text: window.late ? "Check-in is open. The appointment has already started." : "Check-in is open.",
      };
  }
}
