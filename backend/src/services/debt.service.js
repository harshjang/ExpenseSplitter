function integer(value, label) {
  if (typeof value !== "string" || !/^-?(0|[1-9]\d*)$/.test(value)) throw new TypeError(`${label} must be an integer string in paise`);
  return BigInt(value);
}

/** Deterministic greedy settlement plan for a zero-sum set of integer-paise balances. */
export function simplifyDebts(balances) {
  if (!Array.isArray(balances) || balances.length > 1000) throw new TypeError("balances must be an array of at most 1000 members");
  const seen = new Set();
  const debtors = [];
  const creditors = [];
  let total = 0n;
  for (const entry of balances) {
    if (!entry || typeof entry.userId !== "string" || !/^[1-9]\d*$/.test(entry.userId) || seen.has(entry.userId)) throw new TypeError("userId values must be unique positive integer strings");
    seen.add(entry.userId);
    const net = integer(entry.netPaise, "netPaise");
    total += net;
    if (net < 0n) debtors.push({ userId: entry.userId, remaining: -net });
    else if (net > 0n) creditors.push({ userId: entry.userId, remaining: net });
  }
  if (total !== 0n) throw new RangeError("Net balances must sum to zero");
  debtors.sort((a, b) => BigInt(a.userId) < BigInt(b.userId) ? -1 : 1);
  creditors.sort((a, b) => BigInt(a.userId) < BigInt(b.userId) ? -1 : 1);
  const payments = [];
  let d = 0, c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = debtors[d].remaining < creditors[c].remaining ? debtors[d].remaining : creditors[c].remaining;
    payments.push({ fromUser: debtors[d].userId, toUser: creditors[c].userId, amountPaise: amount.toString() });
    debtors[d].remaining -= amount;
    creditors[c].remaining -= amount;
    if (debtors[d].remaining === 0n) d++;
    if (creditors[c].remaining === 0n) c++;
  }
  return payments;
}
