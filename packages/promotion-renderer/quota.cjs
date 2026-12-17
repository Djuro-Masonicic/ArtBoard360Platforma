const PACK_SIZE = 10;
const count = value => Math.max(0, Math.floor(Number(value) || 0));

// Display one entitlement at a time; this never changes the billing balance.
// Older API responses can derive pack progress from the remaining balance.
exports.quotaPresentation = function quotaPresentation(usage) {
  const includedLimit = Math.max(1, count(usage.limit));
  const includedUsed = Math.min(includedLimit, count(usage.used));
  const remaining = count(usage.purchased);
  const paidReserved = count(usage.purchasedReserved);
  const paidUsed = usage.purchasedUsed == null
    ? (remaining > 0 ? (PACK_SIZE - remaining % PACK_SIZE) % PACK_SIZE : 0)
    : count(usage.purchasedUsed);
  const paid = includedUsed >= includedLimit &&
    remaining + paidReserved + paidUsed + count(usage.purchasedTotal) > 0;
  const limit = paid ? PACK_SIZE : includedLimit;
  let used = paid ? paidUsed % PACK_SIZE : includedUsed;
  // Keep the final exhausted pack full; a further purchase opens a fresh pack.
  if (paid && paidUsed > 0 && used === 0 && remaining + paidReserved === 0) used = PACK_SIZE;
  const counterLine = paid
    ? `Kupljeni set: ${used} od ${PACK_SIZE} iskorišćeno${paidReserved ? ` · ${paidReserved} u obradi` : ''}`
    : usage.plan === 'PREMIUM'
      ? `Instagram objave: ${includedUsed} od ${includedLimit} iskorišćeno${usage.periodEnd ? ` · obnova ${new Date(usage.periodEnd).toLocaleDateString('sr-Latn-ME')}` : ''}`
      : `Besplatna objava: ${includedUsed} od ${includedLimit} iskorišćeno · jednom po nalogu`;
  return {
    ...(paid ? { planHead: 'Set od 10 kupljenih objava.' } : {}),
    usedN: used, limitN: limit, usedLabel: paid ? 'Kupljeni set' : usage.plan === 'PREMIUM' ? 'Instagram objave' : 'besplatna objava',
    counterLine, usedPct: `${Math.round(used / limit * 100)}%`,
    segs: Array.from({ length: limit }, (_, i) => ({
      bg: i < used ? 'linear-gradient(90deg,#0D74FF 0%,#8A3BF2 24%,#FE171D 50%,#FF8A1F 74%,#FFD31B 100%)' : '#e3e6ee',
      size: `${limit * 100}% 100%`, pos: limit > 1 ? `${(i / (limit - 1) * 100).toFixed(3)}% 0` : '0 0',
    })),
  };
};
