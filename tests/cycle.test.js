import test from "node:test";
import assert from "node:assert/strict";
import { addDays, findPatterns, findPeriods, isDay, phaseFor, readCycle } from "../public/cycle.js";

const settings = { cycleLength: 28, periodLength: 5, lastStart: null };
const flowDay = (day, flow = 3, symptoms = []) => ({ day, flow, symptoms });

test("dates are checked properly", () => {
  assert.ok(isDay("2028-02-29"));
  assert.ok(!isDay("2026-02-29"));
  assert.ok(!isDay("hello"));
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("a short gap is still the same period", () => {
  const entries = ["2026-01-01", "2026-01-02", "2026-01-05", "2026-01-29"].map((day) => flowDay(day));
  assert.deepEqual(findPeriods(entries), [
    { start: "2026-01-01", end: "2026-01-05" },
    { start: "2026-01-29", end: "2026-01-29" },
  ]);
});

test("spotting does not start a period", () => {
  assert.equal(findPeriods([flowDay("2026-01-01", 1)]).length, 0);
});

test("a new person gets no made up dates", () => {
  const cycle = readCycle([], settings, "2026-01-10");
  assert.equal(cycle.day, null);
  assert.equal(cycle.next, null);
});

test("the next period uses the person's own average", () => {
  const entries = ["2026-01-01", "2026-01-31", "2026-03-02"].map((day) => flowDay(day));
  const cycle = readCycle(entries, settings, "2026-03-05");
  assert.equal(cycle.length, 30);
  assert.equal(cycle.day, 4);
  assert.deepEqual(cycle.next, { early: "2026-03-30", likely: "2026-04-01", late: "2026-04-03" });
});

test("a missed log does not change the average", () => {
  const entries = ["2026-01-01", "2026-01-29", "2026-06-01"].map((day) => flowDay(day));
  assert.equal(readCycle(entries, settings, "2026-06-02").length, 28);
});

test("a late period is noticed", () => {
  const cycle = readCycle([], { ...settings, lastStart: "2026-01-01" }, "2026-02-10");
  assert.equal(cycle.isLate, true);
});

test("phases happen in order", () => {
  const phases = Array.from({ length: 28 }, (_, i) => phaseFor(i + 1, 28, 5));
  assert.deepEqual([...new Set(phases)], ["rest", "sprout", "bloom", "shed"]);
  assert.equal(phases[13], "bloom");
});

test("a pattern needs at least two past cycles", () => {
  const entries = ["2026-01-01", "2026-01-29", "2026-02-26"].map((day) => flowDay(day, 3, ["cramps"]));
  const cycle = readCycle(entries, settings, "2026-02-26");
  assert.deepEqual(findPatterns(entries, cycle), [{ id: "cramps", cycles: 2 }]);
  const fewer = entries.slice(1);
  assert.deepEqual(findPatterns(fewer, readCycle(fewer, settings, "2026-02-26")), []);
});
