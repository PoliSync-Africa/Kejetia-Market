import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MONGODB_MAX_POOL_SIZE,
  MAX_MONGODB_MAX_POOL_SIZE,
  getMongoPoolOptions
} from "../src/lib/mongodb-pool-config.ts";

test("MongoDB pool defaults to the current conservative capacity", () => {
  assert.equal(DEFAULT_MONGODB_MAX_POOL_SIZE, 10);
  assert.deepEqual(getMongoPoolOptions(undefined), {
    maxPoolSize: 10,
    maxConnecting: 4,
    waitQueueTimeoutMS: 2000,
    maxIdleTimeMS: 60000
  });
});

test("MongoDB pool respects valid configured limits", () => {
  assert.equal(getMongoPoolOptions("1").maxPoolSize, 1);
  assert.equal(getMongoPoolOptions("64").maxPoolSize, 64);
  assert.equal(getMongoPoolOptions(String(MAX_MONGODB_MAX_POOL_SIZE)).maxPoolSize, MAX_MONGODB_MAX_POOL_SIZE);
  assert.equal(getMongoPoolOptions("1").maxConnecting, 1);
});

test("MongoDB pool rejects malformed and unsafe capacities", () => {
  for (const value of ["0", "-1", "1.5", "101", "Infinity", "abc"]) {
    assert.throws(() => getMongoPoolOptions(value), /MONGODB_MAX_POOL_SIZE/);
  }
  assert.equal(getMongoPoolOptions("").maxPoolSize, 10);
});
