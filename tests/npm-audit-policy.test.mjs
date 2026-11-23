import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAuditReport } from "../scripts/check-npm-audit-report.mjs";

const withdrawnUrl = "https://github.com/advisories/GHSA-fc5q-39xc-vjpf";

function report(vulnerabilities, high = 0, critical = 0) {
  return {
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: { high, critical, moderate: 0, low: 0, info: 0, total: high + critical } }
  };
}

test("ignores only dependency nodes whose complete advisory chain ends in the withdrawn picomatch advisory", () => {
  const sample = report({
    picomatch: { severity: "high", via: [{ title: "Withdrawn picomatch advisory", url: withdrawnUrl }] },
    fdir: { severity: "high", via: ["picomatch"] },
    "@rollup/pluginutils": { severity: "high", via: ["picomatch"] },
    "@rollup/plugin-commonjs": { severity: "high", via: ["@rollup/pluginutils", "fdir"] },
    "@sentry/nextjs": { severity: "high", via: ["@rollup/plugin-commonjs"] }
  }, 5, 0);

  const result = evaluateAuditReport(sample);
  assert.equal(result.counts.ignoredWithdrawnDependencyNodes, 5);
  assert.equal(result.counts.remainingHigh, 0);
  assert.equal(result.counts.remainingCritical, 0);
  assert.deepEqual(result.active, []);
});

test("does not suppress an independent high-severity advisory", () => {
  const sample = report({
    picomatch: { severity: "high", via: [{ url: withdrawnUrl }] },
    anotherPackage: { severity: "high", via: [{ title: "Another advisory", url: "https://github.com/advisories/GHSA-other" }] }
  }, 2, 0);

  const result = evaluateAuditReport(sample);
  assert.equal(result.counts.ignoredWithdrawnDependencyNodes, 1);
  assert.equal(result.counts.remainingHigh, 1);
  assert.equal(result.active[0].name, "anotherPackage");
});

test("does not suppress a dependency chain mixing withdrawn and active advisories", () => {
  const sample = report({
    picomatch: { severity: "high", via: [{ url: withdrawnUrl }] },
    packageWithTwoIssues: {
      severity: "high",
      via: [
        "picomatch",
        { title: "Active independent advisory", url: "https://github.com/advisories/GHSA-active" }
      ]
    }
  }, 2, 0);

  const result = evaluateAuditReport(sample);
  assert.equal(result.counts.remainingHigh, 1);
  assert.equal(result.active[0].name, "packageWithTwoIssues");
});

test("fails closed for unresolved advisory chains", () => {
  const sample = report({
    packageWithUnknownChain: { severity: "critical", via: ["missing-audit-node"] }
  }, 0, 1);

  const result = evaluateAuditReport(sample);
  assert.equal(result.counts.remainingCritical, 1);
  assert.equal(result.active[0].unresolvedAdvisoryChain, true);
});

test("rejects a malformed or incomplete npm audit report", () => {
  assert.throws(() => evaluateAuditReport({ vulnerabilities: {} }), /missing vulnerability metadata/);
});

test("allows a clean report without any high or critical findings", () => {
  const result = evaluateAuditReport(report({}, 0, 0));
  assert.equal(result.counts.remainingHigh, 0);
  assert.equal(result.counts.remainingCritical, 0);
});
