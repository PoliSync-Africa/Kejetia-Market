import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../src/components/SecuritySurveillanceCentre.tsx", import.meta.url),
  "utf8",
);

test("security surveillance telemetry starts nullable and uses a stable snapshot", () => {
  assert.match(source, /const \[data, setData\] = useState<Payload \| null>\(null\);/);
  assert.match(source, /const currentData = data;/);
  assert.match(source, /const visible = currentData\?\.events \|\| \[\];/);
  assert.match(source, /const totalPages = currentData\?\.pagination\.totalPages \?\? 1;/);
});

test("all telemetry reads inside the guarded JSX use the narrowed snapshot", () => {
  const guardStart = source.indexOf("{currentData && <>");
  assert.notEqual(guardStart, -1, "expected JSX guarded by currentData");

  const guardEnd = source.indexOf("\n    </>}", guardStart);
  assert.notEqual(guardEnd, -1, "expected closing fragment for the guarded JSX");

  const guardedJsx = source.slice(guardStart, guardEnd);
  assert.doesNotMatch(
    guardedJsx,
    /\bdata\s*\./,
    "nullable state must not be dereferenced directly inside guarded JSX",
  );

  for (const expression of [
    "currentData.summary.criticalEvents",
    "currentData.summary.highEvents",
    "currentData.pagination.totalMatchingEvents",
    "currentData.events",
    "currentData.privilegedActions.map(",
    "currentData.safeguards.map(",
  ]) {
    assert.ok(
      guardedJsx.includes(expression),
      `expected guarded JSX to read telemetry through ${expression}`,
    );
  }
});

test("privileged activity remains inside the nullable-data guard", () => {
  const guardStart = source.indexOf("{currentData && <>");
  const guardEnd = source.indexOf("\n    </>}", guardStart);
  const guardedJsx = source.slice(guardStart, guardEnd);

  assert.match(guardedJsx, /currentData\.privilegedActions\.length === 0/);
  assert.match(guardedJsx, /currentData\.privilegedActions\.map\(/);
  assert.doesNotMatch(source, /\bdata\.privilegedActions\.map\(/);
});
