const MAX_BIGINT = 18446744073709551615n;

function positiveInteger(value, label) {
  if (!(Number.isSafeInteger(value) && value > 0) && !(typeof value === "string" && /^[1-9]\d*$/.test(value))) {
    throw Object.assign(new Error(`${label} must be a positive integer`), { code: "INVALID_SPLIT" });
  }
  return BigInt(value);
}

function nonnegativeInteger(value, label) {
  if (!(Number.isSafeInteger(value) && value >= 0) && !(typeof value === "string" && /^(0|[1-9]\d*)$/.test(value))) {
    throw Object.assign(new Error(`${label} must be a nonnegative integer`), { code: "INVALID_SPLIT" });
  }
  return BigInt(value);
}

function orderedParticipants(participants) {
  if (!Array.isArray(participants) || participants.length < 1 || participants.length > 100) {
    throw Object.assign(new Error("A split must include 1 to 100 participants"), { code: "INVALID_SPLIT" });
  }
  const normalized = participants.map((participant) => ({ userId: positiveInteger(participant.userId, "userId"), weight: participant.weight }));
  if (new Set(normalized.map(({ userId }) => userId.toString())).size !== normalized.length) {
    throw Object.assign(new Error("Participants must be unique"), { code: "INVALID_SPLIT" });
  }
  return normalized.sort((a, b) => a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);
}

/** Return deterministic integer-paise shares. Percentages are integer basis points (10000 = 100%). */
export function calculateShares({ amountPaise, splitType, participants }) {
  const amount = positiveInteger(amountPaise, "amountPaise");
  if (amount > MAX_BIGINT) throw Object.assign(new Error("amountPaise exceeds the database range"), { code: "INVALID_SPLIT" });
  const people = orderedParticipants(participants);
  let shares;
  if (splitType === "equal") {
    const base = amount / BigInt(people.length);
    let remainder = amount % BigInt(people.length);
    shares = people.map(({ userId }) => {
      const sharePaise = base + (remainder > 0n ? 1n : 0n);
      if (remainder > 0n) remainder--;
      return { userId: userId.toString(), sharePaise: sharePaise.toString() };
    });
  } else if (splitType === "exact") {
    shares = people.map(({ userId, weight }) => ({ userId: userId.toString(), sharePaise: nonnegativeInteger(weight, "sharePaise").toString() }));
    if (shares.reduce((sum, { sharePaise }) => sum + BigInt(sharePaise), 0n) !== amount) {
      throw Object.assign(new Error("Exact shares must sum to amountPaise"), { code: "INVALID_SPLIT" });
    }
  } else if (splitType === "percentage") {
    const weights = people.map(({ weight }) => nonnegativeInteger(weight, "percentageBasisPoints"));
    if (weights.reduce((sum, value) => sum + value, 0n) !== 10000n) {
      throw Object.assign(new Error("Percentage shares must sum to 10000 basis points"), { code: "INVALID_SPLIT" });
    }
    const quotas = people.map(({ userId }, index) => ({ userId: userId.toString(), numerator: amount * weights[index] }));
    const floors = quotas.map(({ userId, numerator }) => ({ userId, share: numerator / 10000n, remainder: numerator % 10000n }));
    let leftover = amount - floors.reduce((sum, item) => sum + item.share, 0n);
    const priority = [...floors].sort((a, b) => a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : BigInt(a.userId) < BigInt(b.userId) ? -1 : 1);
    for (let i = 0; leftover > 0n; i++, leftover--) priority[i].share++;
    shares = floors.map(({ userId, share }) => ({ userId, sharePaise: share.toString() }));
  } else {
    throw Object.assign(new Error("splitType must be equal, exact, or percentage"), { code: "INVALID_SPLIT" });
  }
  return shares;
}
