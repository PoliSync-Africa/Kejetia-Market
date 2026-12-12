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

test("lockfile uses a patched root minimatch while preserving scoped dependency compatibility", () => {
  const rootMinimatch = lock.packages["node_modules/minimatch"]?.version;
  assert.ok(rootMinimatch && atLeast(rootMinimatch, "11.0.1"), "root minimatch must include the pattern-amplification fix");

  // eslint-config-next v16 consumes the typescript-eslint package entry point.
  // Verify its actual parser chain, which then resolves minimatch through
  // typescript-estree, rather than requiring the removed direct parser edge.
  assert.ok(
    lock.packages["node_modules/eslint-config-next"]?.dependencies?.["typescript-eslint"],
    "eslint-config-next should depend on typescript-eslint"
  );
  assert.ok(
    lock.packages["node_modules/typescript-eslint"]?.dependencies?.["@typescript-eslint/parser"],
    "typescript-eslint should depend on the TypeScript parser"
  );
  assert.ok(
    lock.packages["node_modules/@typescript-eslint/parser"]?.dependencies?.["@typescript-eslint/typescript-estree"],
    "the TypeScript parser should depend on typescript-estree"
  );

  const eslintMinimatch =
    lock.packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"]?.version;
  const globMinimatch = lock.packages["node_modules/glob/node_modules/minimatch"]?.version;

  assert.ok(eslintMinimatch, "eslint-config-next's TypeScript parser should retain its scoped minimatch dependency");
  assert.ok(globMinimatch, "glob should retain its scoped minimatch dependency");
  assert.ok(
    atLeast(eslintMinimatch, "11.0.1"),
    "eslint-config-next's TypeScript parser minimatch must include the pattern-amplification fix",
  );
  assert.ok(
    atLeast(globMinimatch, "11.0.1"),
    "glob minimatch must include the pattern-amplification fix",
  );
});

test("TypeScript is declared only as a development dependency and lockfile root matches the manifest", () => {
  const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const lockRoot = lock.packages[""];

  assert.equal(manifest.dependencies?.typescript, undefined,
    "TypeScript should not be duplicated as a production dependency");
  assert.ok(manifest.devDependencies?.typescript,
    "TypeScript should remain a development dependency for type-checking");
  assert.equal(lockRoot.dependencies?.typescript, undefined,
    "lockfile root should not retain TypeScript as a production dependency");
  assert.equal(lockRoot.devDependencies?.typescript, manifest.devDependencies.typescript,
    "lockfile root TypeScript development range should match package.json");
  assert.equal(lock.packages["node_modules/typescript"]?.dev, true,
    "the resolved TypeScript package should remain development-only");
});
