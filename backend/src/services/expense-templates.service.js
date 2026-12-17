export const expenseTemplates = Object.freeze([
  { key: "mess", label: "Mess", description: "Mess expense" },
  { key: "groceries", label: "Groceries", description: "Shared groceries" },
  { key: "utilities", label: "Utilities", description: "Shared utilities" },
  { key: "internet", label: "Internet", description: "Internet bill" },
  { key: "cleaning", label: "Cleaning supplies", description: "Cleaning supplies" },
  { key: "laundry", label: "Laundry", description: "Laundry expense" },
  { key: "repairs", label: "Repairs", description: "Room repair" },
  { key: "snacks", label: "Snacks", description: "Shared snacks" },
  { key: "transport", label: "Transport", description: "Shared transport" },
]);

export function findExpenseTemplate(key) {
  return expenseTemplates.find((template) => template.key === key) || null;
}
