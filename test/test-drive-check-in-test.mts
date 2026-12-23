import { describeCheckInWindow, describeOpensAt } from "../src/lib/utils/test-drive-check-in";

let fails = 0;
const eq = (l: string, got: unknown, want: unknown) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) {
    console.log(`FAIL ${l}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
    fails++;
  } else console.log(`ok   ${l} = ${JSON.stringify(got)}`);
};

// 17 Dec 2026, 09:00 in Dubai (UTC+4).
const NOW = Date.parse("2026-12-17T05:00:00Z");

console.log("--- when check-in opens, with the day ---");
eq("later today", describeOpensAt("2026-12-17T06:00:00Z", NOW), "today at 10:00");
eq("tomorrow", describeOpensAt("2026-12-18T06:00:00Z", NOW), "tomorrow at 10:00");
eq("further ahead", describeOpensAt("2026-12-21T06:00:00Z", NOW), "on Mon 21 Dec at 10:00");
eq("past Dubai midnight is the next day", describeOpensAt("2026-12-17T20:30:00Z", NOW), "tomorrow at 00:30");

console.log("\n--- the sentence ---");
eq(
  "too early",
  describeCheckInWindow({ state: "too_early", opensAtIso: "2026-12-18T06:00:00Z" }, NOW).text,
  "Check-in opens tomorrow at 10:00.",
);

if (fails > 0) {
  console.log(`\ntest-drive-check-in-test: ${fails} failed`);
  process.exit(1);
}
console.log("\ntest-drive-check-in-test: all passed");
