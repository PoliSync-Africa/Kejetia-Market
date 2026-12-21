import http from "k6/http";
import { check, fail, sleep } from "k6";
import { SharedArray } from "k6/data";
import exec from "k6/execution";

const targetVus = Number(__ENV.TARGET_VUS || 1000);
const baseUrl = (__ENV.BASE_URL || "").replace(/\/$/, "");
const rampDuration = __ENV.RAMP_DURATION || "10m";
const holdDuration = __ENV.HOLD_DURATION || "1m";
const usersPath = __ENV.AUTH_USERS_FILE || "./tests/load/auth-users.json";

// High-volume tests must be deliberate. A typo must not accidentally launch
// 100,000 virtual users against production or a small local load generator.
if (!baseUrl) throw new Error("Set BASE_URL to a dedicated staging environment.");
if (/kejetiaonlinemall\.com|kejetia-market\.onrender\.com/i.test(baseUrl)) {
  throw new Error("Production hostnames are prohibited. Use a dedicated staging URL.");
}
if (!Number.isInteger(targetVus) || targetVus < 1) throw new Error("TARGET_VUS must be a positive integer.");
if (targetVus > 10000 && __ENV.ALLOW_EXTREME_LOAD_TEST !== "YES") {
  throw new Error("For TARGET_VUS above 10,000, explicitly set ALLOW_EXTREME_LOAD_TEST=YES.");
}

const users = new SharedArray("dedicated staging auth users", () => {
  const parsed = JSON.parse(open(usersPath));
  if (!Array.isArray(parsed)) throw new Error("AUTH_USERS_FILE must contain a JSON array.");
  return parsed;
});

export const options = {
  stages: [
    { duration: rampDuration, target: targetVus },
    { duration: holdDuration, target: targetVus },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<1000", "p(99)<2500"],
  },
};

function authLoadScenario() {
  // One unique disposable account per VU avoids testing the production-like
  // account lockout policy by repeatedly signing in to the same identity.
  if (__ITER === 0) {
    const account = users[exec.vu.idInTest - 1];
    if (!account || typeof account.identifier !== "string" || typeof account.password !== "string") {
      fail("AUTH_USERS_FILE must provide one unique { identifier, password } entry per VU.");
    }

    const login = http.post(
      `${baseUrl}/api/auth/signin`,
      JSON.stringify({ identifier: account.identifier, password: account.password }),
      { headers: { "Content-Type": "application/json" }, tags: { flow: "signin" } },
    );
    const loggedIn = check(login, {
      "login returns HTTP 200": (response) => response.status === 200,
    });
    if (!loggedIn) {
      sleep(1);
      return;
    }

    for (let requestIndex = 0; requestIndex < 5; requestIndex += 1) {
      const session = http.get(`${baseUrl}/api/auth/me`, {
        tags: { flow: "authenticated-session" },
      });
      check(session, {
        "authenticated session remains valid": (response) =>
          response.status === 200 && response.json("authenticated") === true,
      });
    }
  }

  // Keep successful sessions alive during the ramp/hold window so the test
  // includes concurrent authenticated users as well as the initial login burst.
  sleep(1);
}

export default authLoadScenario;
