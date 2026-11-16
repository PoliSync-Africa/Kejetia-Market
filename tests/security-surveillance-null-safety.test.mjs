import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../src/components/SecuritySurveillanceCentre.tsx", import.meta.url),
  "utf8",
);

test("security surveillance JSX narrows telemetry through a stable nullable-data snapshot", () => {
  assert.match(source, /const \[data, setData\] = useState<Payload \| null>\(null\);/);
  assert.match(source, /const currentData = data;/);
  assert.match(source, /\{currentData && <>/);
  assert.match(source, /currentData\.privilegedActions\.map\(/);
  assert.doesNotMatch(source, /data\.privilegedActions\.map\(/);
});
