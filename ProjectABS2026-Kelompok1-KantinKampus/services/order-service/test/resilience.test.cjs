const test = require("node:test");
const assert = require("node:assert/strict");
const { CircuitBreaker, CircuitOpenError, retry } = require("../../shared/resilience.cjs");

test("retries temporary dependency errors and stops after recovery", async () => {
  let calls = 0;
  const result = await retry(
    async () => {
      calls += 1;
      if (calls < 3) throw Object.assign(new Error("temporary"), { availability: true });
      return "recovered";
    },
    { attempts: 3, delayMs: 0, sleep: async () => {} }
  );
  assert.equal(result, "recovered");
  assert.equal(calls, 3);
});

test("opens after consecutive dependency failures and allows a recovery probe", async () => {
  let now = 1000;
  const breaker = new CircuitBreaker({
    failureThreshold: 2,
    resetTimeoutMs: 100,
    now: () => now,
  });
  const fail = async () => {
    throw Object.assign(new Error("offline"), { availability: true });
  };

  await assert.rejects(breaker.execute(fail), /offline/);
  await assert.rejects(breaker.execute(fail), /offline/);
  assert.equal(breaker.state, "open");
  await assert.rejects(breaker.execute(async () => "not reached"), CircuitOpenError);

  now += 101;
  assert.equal(await breaker.execute(async () => "recovered"), "recovered");
  assert.equal(breaker.state, "closed");
});
