import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const lock = JSON.parse(
  readFileSync(new URL("../package-lock.json", import.meta.url), "utf8")
);

function atLeast(version, target) {
  const parse = (value) => value.split(".").slice(0, 3).map((part) => Number.parseInt(part, 10) || 0);
  const left = parse(version);
  const right = parse(target);
  for (let i = 0; i < 3; i += 1) {
    if (left[i] > right[i]) return true;
    if (left[i] < right[i]) return false;
  }
  return true;
}

test("lockfile keeps glob on a version patched for abort-signal traversal", () => {
  const globPackages = Object.entries(lock.packages)
    .filter(([path]) => path === "node_modules/glob" || path.endsWith("/node_modules/glob"));
  assert.ok(globPackages.length > 0, "glob should be present in the committed lockfile");

  const vulnerable = globPackages.filter(([, metadata]) => !atLeast(metadata.version, "14.0.4"));
  assert.deepEqual(
    vulnerable.map(([path, metadata]) => ({ path, version: metadata.version })),
    [],
    "glob versions before 14.0.4 are affected by GHSA-3g3m-2fjr-6pw4"
  );
});

test("lockfile keeps minimatch on a version patched for pattern amplification", () => {
  const minimatchPackages = Object.entries(lock.packages)
    .filter(([path]) => path === "node_modules/minimatch" || path.endsWith("/node_modules/minimatch"));
  assert.ok(minimatchPackages.length > 0, "minimatch should be present in the committed lockfile");

  const vulnerable = minimatchPackages.filter(([, metadata]) => {
    const major = Number.parseInt(String(metadata.version).split(".")[0], 10);
    return major >= 7 && !atLeast(metadata.version, "11.0.1");
  });
  assert.deepEqual(
    vulnerable.map(([path, metadata]) => ({ path, version: metadata.version })),
    [],
    "minimatch versions >=7 and below 11.0.1 are affected by GHSA-g3hv-75wg-m249"
  );
});

test("lockfile preserves the ESLint-compatible root minimatch while scoping patched versions", () => {
  assert.equal(lock.packages["node_modules/minimatch"]?.version, "3.1.5");
  // eslint-config-next consumes @typescript-eslint/parser, which in turn
  // resolves minimatch through typescript-estree. Keep that actual transitive
  // resolution patched instead of requiring a nonexistent direct child entry.
  assert.ok(lock.packages["node_modules/eslint-config-next"]?.dependencies?.["@typescript-eslint/parser"]);
  assert.ok(lock.packages["node_modules/@typescript-eslint/parser"]?.dependencies?.["@typescript-eslint/typescript-estree"]);
  assert.ok(
    atLeast(lock.packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"]?.version ?? "0.0.0", "11.0.1"),
    "eslint-config-next's TypeScript parser must resolve to a patched nested minimatch",
  );
  assert.ok(
    atLeast(lock.packages["node_modules/glob/node_modules/minimatch"]?.version ?? "0.0.0", "11.0.1"),
    "glob must resolve to a patched nested minimatch",
  );

  const eslintMinimatch = lock.packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"]?.version;
  const globMinimatch = lock.packages["node_modules/glob/node_modules/minimatch"]?.version;

  assert.ok(eslintMinimatch, "eslint-config-next's TypeScript parser should retain its scoped minimatch dependency");
  assert.ok(globMinimatch, "glob should retain its scoped minimatch dependency");
  assert.ok(atLeast(eslintMinimatch, "11.0.1"), "eslint-config-next's TypeScript parser minimatch must include the pattern-amplification fix");

  // eslint-config-next uses @typescript-eslint/parser; typescript-estree has
  // its own patched minimatch, while the root remains ESLint-compatible.
  assert.ok(lock.packages["node_modules/eslint-config-next"], "eslint-config-next should be present");
  assert.ok(lock.packages["node_modules/@typescript-eslint/parser"], "eslint-config-next parser should be present");
  const eslintMinimatch = lock.packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"]?.version;
  const globMinimatch = lock.packages["node_modules/glob/node_modules/minimatch"]?.version;

  assert.ok(eslintMinimatch, "typescript-estree should retain its scoped minimatch dependency");
  assert.ok(globMinimatch, "glob should retain its scoped minimatch dependency");
  assert.ok(atLeast(eslintMinimatch, "11.0.1"), "eslint-config-next dependency minimatch must include the pattern-amplification fix");
  assert.ok(atLeast(globMinimatch, "11.0.1"), "glob minimatch must include the pattern-amplification fix");
});
