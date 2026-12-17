/**
 * Dependency-free checks for astronomy.js.   Run:  node tests/astronomy.test.js
 *
 * Reference values:
 *  - REFERENCE_PHASES come from the independent `ephem` library (PyEphem).
 *  - ECLIPSES are NASA GSFC "greatest eclipse" times (Terrestrial Time). A solar
 *    eclipse happens at new moon and a lunar eclipse at full moon, so our
 *    new/full moon time must fall close to NASA's greatest-eclipse time.
 */

const assert = require("assert");
const A = require("../astronomy.js");

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok   ${name}`); }
  catch (e) { console.error(`  FAIL ${name}\n       ${e.message}`); process.exitCode = 1; }
}

const MIN = 60000;
const DAY = 86400000;

const REFERENCE_PHASES = [
  ["2026-12-24T01:28:09Z", "full"], ["2027-01-07T20:24:18Z", "new"],
  ["2027-06-11T10:56:02Z", "first-quarter"], ["2027-06-27T04:54:15Z", "last-quarter"],
  ["2029-03-30T02:26:18Z", "full"], ["2029-03-15T04:19:09Z", "new"],
  ["2024-01-25T17:53:57Z", "full"], ["2030-11-18T08:32:12Z", "last-quarter"],
];

const ECLIPSES = [
  ["solar", "new", "2026-08-12T17:47:05Z"], ["solar", "new", "2027-02-06T16:00:47Z"],
  ["solar", "new", "2027-08-02T10:07:49Z"], ["solar", "new", "2028-01-26T15:08:58Z"],
  ["solar", "new", "2028-07-22T02:56:39Z"], ["solar", "new", "2029-01-14T17:13:47Z"],
  ["lunar", "full", "2026-03-03T11:34:52Z"], ["lunar", "full", "2027-02-20T23:14:06Z"],
  ["lunar", "full", "2028-12-31T16:53:15Z"], ["lunar", "full", "2029-06-26T03:23:22Z"],
];

console.log("astronomy.js");

test("primary phase times match ephem to within 3 minutes", () => {
  for (const [iso, key] of REFERENCE_PHASES) {
    const t = new Date(iso);
    const found = A.getPrimaryPhasesBetween(new Date(t - DAY), new Date(+t + DAY)).find((p) => p.key === key);
    assert.ok(found, `no ${key} found near ${iso}`);
    const diff = Math.abs(found.date - t) / MIN;
    assert.ok(diff < 3, `${key} ${iso}: off by ${diff.toFixed(1)} min`);
  }
});

test("NASA eclipse times sit within 20 minutes of our new/full moon", () => {
  for (const [kind, key, td] of ECLIPSES) {
    const tt = new Date(td);
    const ut = new Date(+tt - A.deltaT(tt.getUTCFullYear() + 0.5) * 1000); // NASA lists TD
    const p = A.getPrimaryPhasesBetween(new Date(+ut - 2 * DAY), new Date(+ut + 2 * DAY)).find((x) => x.key === key);
    assert.ok(p, `${kind} ${td}: no ${key} moon found`);
    const diff = Math.abs(p.date - ut) / MIN;
    assert.ok(diff < 20, `${kind} ${td}: ${diff.toFixed(1)} min apart`);
  }
});

test("phases come in order, about 7.4 days apart", () => {
  const list = A.getPrimaryPhasesBetween(new Date("2026-01-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"));
  for (let i = 1; i < list.length; i++) {
    assert.strictEqual(list[i].quarter, (list[i - 1].quarter + 1) % 4, "phase order");
    const gap = (list[i].date - list[i - 1].date) / DAY;
    assert.ok(gap > 6.3 && gap < 8.5, `gap ${gap.toFixed(2)} days`);
  }
  assert.ok(list.length >= 49 && list.length <= 50, `expected ~49 phases in a year, got ${list.length}`);
});

test("illumination is about 0% at new moon and 100% at full moon", () => {
  const newMoon = A.getPhaseInfo(new Date("2027-01-07T20:24:18Z"));
  const full = A.getPhaseInfo(new Date("2026-12-24T01:28:09Z"));
  assert.ok(newMoon.illumination < 0.003, `new: ${newMoon.illumination}`);
  assert.ok(full.illumination > 0.997, `full: ${full.illumination}`);
  assert.strictEqual(newMoon.phaseName, "New Moon");
  assert.strictEqual(full.phaseName, "Full Moon");
});

test("first quarter is about 50% lit and waxing; last quarter waning", () => {
  const fq = A.getPhaseInfo(new Date("2027-06-11T10:56:02Z"));
  const lq = A.getPhaseInfo(new Date("2027-06-27T04:54:15Z"));
  assert.ok(Math.abs(fq.illumination - 0.5) < 0.01 && fq.waxing);
  assert.ok(Math.abs(lq.illumination - 0.5) < 0.01 && !lq.waxing);
});

test("moon age resets at new moon and stays within a synodic month", () => {
  const justAfter = A.getPhaseInfo(new Date(+new Date("2027-01-07T20:24:18Z") + 3600000));
  assert.ok(justAfter.age > 0 && justAfter.age < 0.1, `age ${justAfter.age}`);
  for (let d = 0; d < 400; d += 3.7) {
    const age = A.getPhaseInfo(new Date(Date.UTC(2026, 0, 1) + d * DAY)).age;
    assert.ok(age >= 0 && age < 29.9, `age ${age} on day ${d}`);
  }
});

test("phase fraction rises monotonically through a cycle", () => {
  let prev = -1;
  for (let h = 0; h < 29 * 24; h += 6) {
    const f = A.getPhaseFraction(new Date(+new Date("2027-01-08T00:00:00Z") + h * 3600000));
    assert.ok(f > prev || (prev > 0.9 && f < 0.1), `fraction went backwards at +${h}h`);
    prev = f;
  }
});

test("upcoming phases are the next four, in cycle order", () => {
  const next = A.getUpcomingPrimaryPhases(new Date("2026-12-17T00:00:00Z"), 4);
  assert.deepStrictEqual(next.map((p) => p.key), ["first-quarter", "full", "last-quarter", "new"]);
  assert.strictEqual(next[1].date.toISOString().slice(0, 10), "2026-12-24");
});

test("getDayRange gives consecutive days", () => {
  const days = A.getDayRange(new Date(2026, 11, 17, 12), 6, 14);
  assert.strictEqual(days.length, 21);
  assert.strictEqual(days[6].offset, 0);
});

test("sub-solar longitude and sunlight geometry", () => {
  assert.strictEqual(Math.round(A.getSubsolarLongitude(0.5)), 0); // full moon: Sun over the centre of the near side
  assert.strictEqual(Math.round(A.getSubsolarLongitude(0.25)), 90); // first quarter: Sun over 90 E
  assert.ok(A.getSolarElevationAt(0, 0, 0.5) > 85, "centre of the disc at full moon should have a high Sun");
  assert.ok(A.getSolarElevationAt(0, 0, 0.0) < -85, "centre of the disc at new moon is in night");
});

test("anti-solar altitude: Moon is high at midnight local time and low at noon (full moon)", () => {
  // 2026-12-24 ~01:28 UTC is about 06:58 in Delhi (sunrise) and ~20:28 the evening before in New York
  const ny = A.getAntisolarAltitude(new Date("2026-12-24T05:00:00Z"), 40.71, -74.0); // midnight in New York
  const delhiNoon = A.getAntisolarAltitude(new Date("2026-12-24T06:30:00Z"), 28.61, 77.21); // noon in Delhi
  assert.ok(ny > 45, `New York at midnight: ${ny}`);
  assert.ok(delhiNoon < -30 && delhiNoon > -45, `Delhi at noon: ${delhiNoon}`); // Sun is ~38 deg up, so the opposite point is ~-38
});

console.log(`\n${passed} passed`);
