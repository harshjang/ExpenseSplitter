import test from "node:test";
import assert from "node:assert/strict";
import { simplifyDebts } from "../src/services/debt.service.js";

test("debt simplification conserves every paise and is deterministic", () => {
  const result = simplifyDebts([{ userId: "3", netPaise: "-70" }, { userId: "2", netPaise: "40" }, { userId: "1", netPaise: "30" }]);
  assert.deepEqual(result, [
    { fromUser: "3", toUser: "1", amountPaise: "30" },
    { fromUser: "3", toUser: "2", amountPaise: "40" },
  ]);
  const sent = new Map(); const received = new Map();
  for (const payment of result) {
    sent.set(payment.fromUser, (sent.get(payment.fromUser) || 0n) + BigInt(payment.amountPaise));
    received.set(payment.toUser, (received.get(payment.toUser) || 0n) + BigInt(payment.amountPaise));
  }
  assert.equal(sent.get("3"), 70n);
  assert.equal(received.get("1") + received.get("2"), 70n);
});

test("debt simplification rejects unbalanced and duplicate input", () => {
  assert.throws(() => simplifyDebts([{ userId: "1", netPaise: "10" }]), RangeError);
  assert.throws(() => simplifyDebts([{ userId: "1", netPaise: "0" }, { userId: "1", netPaise: "0" }]), TypeError);
});
