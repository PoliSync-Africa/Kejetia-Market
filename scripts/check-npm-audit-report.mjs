import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Temporary compatibility with npm's lagging audit feed. GitHub marked this
// advisory withdrawn on 2026-11-18. Remove this entry once npm audit no longer
// reports it. Never allowlist the affected package name by itself.
export const WITHDRAWN_ADVISORIES = new Map([
  [
    "https://github.com/advisories/GHSA-fc5q-39xc-vjpf",
    {
      id: "GHSA-fc5q-39xc-vjpf",
      withdrawnOn: "2026-11-18",
      reason: "GitHub Advisory Database marks the picomatch advisory as withdrawn."
    }
  ]
]);

function normalizeAdvisoryUrl(value) {
  return typeof value === "string" ? value.trim().replace(/\/$/, "") : "";
}

function collectRootAdvisories(name, vulnerabilities, visiting = new Set()) {
  const item = vulnerabilities[name];
  if (!item || !Array.isArray(item.via) || item.via.length === 0 || visiting.has(name)) {
    return { urls: [], unresolved: true };
  }

  const nextVisiting = new Set(visiting);
  nextVisiting.add(name);
  const urls = [];
  let unresolved = false;

  for (const via of item.via) {
    if (typeof via === "string") {
      const nested = collectRootAdvisories(via, vulnerabilities, nextVisiting);
      urls.push(...nested.urls);
      unresolved ||= nested.unresolved;
      continue;
    }
    if (via && typeof via === "object") {
      const url = normalizeAdvisoryUrl(via.url);
      if (url) urls.push(url);
      else unresolved = true;
      continue;
    }
    unresolved = true;
  }

  return { urls: [...new Set(urls)], unresolved };
}

export function evaluateAuditReport(report) {
  if (!report || typeof report !== "object" ||
      !report.vulnerabilities || typeof report.vulnerabilities !== "object" ||
      !report.metadata || !report.metadata.vulnerabilities) {
    throw new Error("npm audit report is missing vulnerability metadata; failing closed.");
  }

  const vulnerabilities = report.vulnerabilities;
  let ignoredWithdrawnPackages = 0;
  const active = [];

  for (const [name, item] of Object.entries(vulnerabilities)) {
    if (!item || !["high", "critical"].includes(item.severity)) continue;

    const roots = collectRootAdvisories(name, vulnerabilities);
    const hasRoots = roots.urls.length > 0;
    const onlyKnownWithdrawn = hasRoots &&
      !roots.unresolved &&
      roots.urls.every((url) => WITHDRAWN_ADVISORIES.has(url));

    if (onlyKnownWithdrawn) {
      ignoredWithdrawnPackages += 1;
      continue;
    }

    active.push({
      name,
      severity: item.severity,
      advisoryUrls: roots.urls,
      unresolvedAdvisoryChain: roots.unresolved
    });
  }

  const counts = {
    reportedHigh: report.metadata.vulnerabilities.high ?? 0,
    reportedCritical: report.metadata.vulnerabilities.critical ?? 0,
    ignoredWithdrawnDependencyNodes: ignoredWithdrawnPackages,
    remainingHigh: active.filter((item) => item.severity === "high").length,
    remainingCritical: active.filter((item) => item.severity === "critical").length
  };

  return { counts, active };
}

export function runAuditPolicy(report, logger = console) {
  const { counts, active } = evaluateAuditReport(report);
  logger.log("npm audit policy summary");
  logger.log(JSON.stringify(counts, null, 2));

  if (counts.ignoredWithdrawnDependencyNodes > 0) {
    for (const [url, details] of WITHDRAWN_ADVISORIES) {
      logger.log(`Scoped exception ${details.id} (${details.withdrawnOn}): ${url}`);
      logger.log(details.reason + " The exception applies only when every root advisory for a dependency node is this exact URL.");
    }
  }
  for (const item of active) {
    logger.error(`Blocking ${item.severity} vulnerability: ${item.name}; rootAdvisories=${JSON.stringify(item.advisoryUrls)}; unresolved=${item.unresolvedAdvisoryChain}`);
  }
  return counts.remainingHigh === 0 && counts.remainingCritical === 0;
}

function main() {
  const reportPath = resolve(process.argv[2] || "npm-audit-report.json");
  let report;
  try {
    report = JSON.parse(readFileSync(reportPath, "utf8"));
  } catch (error) {
    console.error("Could not read a valid npm audit report; failing closed.", error instanceof Error ? error.message : "");
    process.exitCode = 1;
    return;
  }
  try {
    if (!runAuditPolicy(report)) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "npm audit policy failed; failing closed.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
