import test from "node:test";
import assert from "node:assert/strict";
import { getPaystackApiUrl } from "../src/lib/paystack-api-url.mjs";

function withEnvironment(values, fn) {
  const previous = {};
  for (const key of Object.keys(values)) {
    previous[key] = process.env[key];
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("production always targets the official Paystack API even when mock environment variables are present", () => {
  withEnvironment({
    NODE_ENV: "production",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://169.254.169.254:80",
  }, () => {
    assert.equal(
      getPaystackApiUrl("/transaction/verify/ref-123"),
      "https://api.paystack.co/transaction/verify/ref-123",
    );
  });
});

test("production E2E uses the mock only with the synthetic key and disposable loopback database", () => {
  withEnvironment({
    NODE_ENV: "production",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
    PAYSTACK_SECRET_KEY: "kejetia-e2e-not-a-real-secret",
    MONGODB_DB: "kejetia_shopping_journey_test",
    MONGODB_URI: "mongodb://127.0.0.1:27017/?replicaSet=rs0",
  }, () => {
    assert.equal(
      getPaystackApiUrl("/transaction/initialize"),
      "http://127.0.0.1:43117/transaction/initialize",
    );
  });
});

test("production mock mode stays disabled without the exact synthetic key and isolated database", () => {
  withEnvironment({
    NODE_ENV: "production",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
    PAYSTACK_SECRET_KEY: "some-other-key",
    MONGODB_DB: "kejetia_shopping_journey_test",
    MONGODB_URI: "mongodb://127.0.0.1:27017/?replicaSet=rs0",
  }, () => {
    assert.equal(
      getPaystackApiUrl("/transaction/initialize"),
      "https://api.paystack.co/transaction/initialize",
    );
  });
});

test("explicit non-production mock mode accepts a loopback test service", () => {
  withEnvironment({
    NODE_ENV: "development",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
  }, () => {
    assert.equal(
      getPaystackApiUrl("/transaction/initialize"),
      "http://127.0.0.1:43117/transaction/initialize",
    );
  });
});

test("mock mode rejects non-loopback, secure-protocol mismatch, credentials, and path overrides", () => {
  const invalidUrls = [
    "http://169.254.169.254/latest/meta-data",
    "http://10.0.0.1:8080",
    "https://127.0.0.1:43117",
    "http://user:pass@127.0.0.1:43117",
    "http://127.0.0.1:43117/custom-base",
  ];
  for (const url of invalidUrls) {
    withEnvironment({
      NODE_ENV: "development",
      KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
      KEJETIA_TEST_PAYSTACK_MOCK_URL: url,
    }, () => {
      assert.throws(() => getPaystackApiUrl("/transaction/initialize"), /loopback origin/);
    });
  }
});

test("mock routing requires an explicit feature flag and cannot alter the fixed official origin by path tricks", () => {
  withEnvironment({
    NODE_ENV: "development",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "false",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
  }, () => {
    assert.equal(getPaystackApiUrl("/transaction/initialize"), "https://api.paystack.co/transaction/initialize");
  });
  withEnvironment({
    NODE_ENV: "development",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
  }, () => {
    assert.throws(() => getPaystackApiUrl("//example.com/steal"), /absolute paths/);
  });
});

test("production mock mode stays disabled when the synthetic key points at a remote database", () => {
  withEnvironment({
    NODE_ENV: "production",
    KEJETIA_TEST_PAYSTACK_MOCK_ENABLED: "true",
    KEJETIA_TEST_PAYSTACK_MOCK_URL: "http://127.0.0.1:43117",
    PAYSTACK_SECRET_KEY: "kejetia-e2e-not-a-real-secret",
    MONGODB_DB: "kejetia_shopping_journey_test",
    MONGODB_URI: "mongodb+srv://example.invalid/production",
  }, () => {
    assert.equal(
      getPaystackApiUrl("/transaction/initialize"),
      "https://api.paystack.co/transaction/initialize",
    );
  });
});
