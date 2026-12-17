import test from "node:test";
import assert from "node:assert/strict";
import { expenseTemplates, findExpenseTemplate } from "../src/services/expense-templates.service.js";

test("expense templates have unique stable keys and safe defaults", () => {
  assert.ok(expenseTemplates.length >= 5);
  assert.equal(new Set(expenseTemplates.map(({ key }) => key)).size, expenseTemplates.length);
  assert.deepEqual(findExpenseTemplate("mess"), { key: "mess", label: "Mess", description: "Mess expense" });
  assert.equal(findExpenseTemplate("unknown"), null);
});
