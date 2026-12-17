import test from "node:test";
import assert from "node:assert/strict";
import { calculateShares } from "../src/services/split.service.js";

test("equal splits preserve each paise with deterministic remainder", () => {
  assert.deepEqual(calculateShares({ amountPaise: 100, splitType: "equal", participants: [{ userId: 3 }, { userId: 1 }, { userId: 2 }] }), [
    { userId: "1", sharePaise: "34" }, { userId: "2", sharePaise: "33" }, { userId: "3", sharePaise: "33" },
  ]);
});

test("exact shares validate totals using integer paise", () => {
  assert.deepEqual(calculateShares({ amountPaise: 100, splitType: "exact", participants: [{ userId: 1, weight: 30 }, { userId: 2, weight: 70 }] }), [
    { userId: "1", sharePaise: "30" }, { userId: "2", sharePaise: "70" },
  ]);
  assert.throws(() => calculateShares({ amountPaise: 100, splitType: "exact", participants: [{ userId: 1, weight: 30 }] }), { code: "INVALID_SPLIT" });
});

test("percentage splits use basis points and largest remainder without floating point", () => {
  assert.deepEqual(calculateShares({ amountPaise: "101", splitType: "percentage", participants: [{ userId: 2, weight: 5000 }, { userId: 1, weight: 5000 }] }), [
    { userId: "1", sharePaise: "51" }, { userId: "2", sharePaise: "50" },
  ]);
  assert.throws(() => calculateShares({ amountPaise: 100, splitType: "percentage", participants: [{ userId: 1, weight: 100 }] }), { code: "INVALID_SPLIT" });
});

test("exact and percentage splits allow zero-share participants", () => {
  assert.deepEqual(calculateShares({ amountPaise: 100, splitType: "exact", participants: [{ userId: 1, weight: 100 }, { userId: 2, weight: 0 }] }), [
    { userId: "1", sharePaise: "100" }, { userId: "2", sharePaise: "0" },
  ]);
  assert.deepEqual(calculateShares({ amountPaise: 100, splitType: "percentage", participants: [{ userId: 1, weight: 10000 }, { userId: 2, weight: 0 }] }), [
    { userId: "1", sharePaise: "100" }, { userId: "2", sharePaise: "0" },
  ]);
});

test("split inputs reject duplicate participants and invalid amounts", () => {
  assert.throws(() => calculateShares({ amountPaise: 0, splitType: "equal", participants: [{ userId: 1 }] }), { code: "INVALID_SPLIT" });
  assert.throws(() => calculateShares({ amountPaise: 20, splitType: "equal", participants: [{ userId: 1 }, { userId: 1 }] }), { code: "INVALID_SPLIT" });
});
