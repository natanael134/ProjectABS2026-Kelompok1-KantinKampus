const test = require("node:test");
const assert = require("node:assert/strict");
const { canTransition, validateOrderInput } = require("../src/domain.cjs");

test("validates a non-empty order with bounded quantities", () => {
  assert.equal(validateOrderInput({ items: [{ menuId: "nasi-goreng", quantity: 2 }] }), null);
  assert.match(validateOrderInput({ items: [] }), /1 sampai 10/);
  assert.match(validateOrderInput({ items: [{ menuId: "es-teh", quantity: 21 }] }), /antara 1 dan 20/);
});

test("allows only the declared order status transitions", () => {
  assert.equal(canTransition("created", "accepted"), true);
  assert.equal(canTransition("accepted", "preparing"), true);
  assert.equal(canTransition("created", "ready"), false);
  assert.equal(canTransition("ready", "cancelled"), false);
});

test("rejects malformed menu identifiers and non-integer quantities", () => {
  assert.notEqual(validateOrderInput({ items: [{ menuId: "", quantity: 1 }] }), null);
  assert.notEqual(validateOrderInput({ items: [{ menuId: "nasi-goreng", quantity: 1.5 }] }), null);
});
