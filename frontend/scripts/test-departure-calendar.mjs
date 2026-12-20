import assert from "node:assert/strict";
import { kathmanduDate, monthIndex, monthKey, monthCells, selectable, formatTravelDate, tripEndDate, isWithinTrip } from "../src/lib/packages/departure-calendar.ts";

assert.equal(kathmanduDate(new Date("2026-12-20T18:15:00Z")), "2026-12-21");
assert.equal(monthKey(monthIndex("2026-12-20") + 1), "2027-01");
assert.equal(monthCells(monthIndex("2028-02-01")).filter(Boolean).length, 29);
assert.equal(monthCells(monthIndex("2027-01-01")).indexOf("2027-01-01"), 5);
assert.equal(selectable("2026-12-19", "2026-12-20"), false);
assert.equal(selectable("2026-12-20", "2026-12-20"), true);
for (const status of ["sold_out", "cancelled"]) {
  assert.equal(selectable("2026-12-21", "2026-12-20", { status }), false);
}
for (const status of ["available", "guaranteed"]) {
  assert.equal(selectable("2026-12-21", "2026-12-20", { status }), true);
}
assert.equal(selectable("2026-12-21", "2026-12-20"), true);
assert.equal(formatTravelDate("2026-12-20"), "20 Dec 2026");
assert.equal(tripEndDate("2026-12-01", 5), "2026-12-05");
assert.equal(tripEndDate("2026-12-30", 5), "2027-01-03");
assert.equal(tripEndDate("2028-02-28", 3), "2028-03-01");
assert.equal(tripEndDate("2026-12-01", 1), "2026-12-01");
assert.equal(tripEndDate("", 5), "");
assert.equal(tripEndDate("2026-12-01", 0), "");
assert.equal(isWithinTrip("2026-12-05", "2026-12-01", 5), true);
assert.equal(isWithinTrip("2026-12-06", "2026-12-01", 5), false);
assert.equal(isWithinTrip("2027-01-02", "2026-12-30", 5), true);
console.log("All departure calendar checks passed.");
