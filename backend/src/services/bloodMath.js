// Pure clinical helpers — no I/O. Whole-blood compatibility and inventory math.

const COMPATIBILITY = {
  'O-':  ['O-'],
  'O+':  ['O-', 'O+'],
  'A-':  ['O-', 'A-'],
  'A+':  ['O-', 'O+', 'A-', 'A+'],
  'B-':  ['O-', 'B-'],
  'B+':  ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_SHELF_DAYS = 42;

function compatibleDonors(recipientGroup) {
  const groups = COMPATIBILITY[recipientGroup];
  return groups ? groups.slice() : [recipientGroup];
}

function matchRank(donorGroup, recipientGroup) {
  if (donorGroup === recipientGroup) return 2;
  if (compatibleDonors(recipientGroup).indexOf(donorGroup) !== -1) return 1;
  return 0;
}

function expiresOn(collectedAt, shelfDays = DEFAULT_SHELF_DAYS) {
  const start = new Date(collectedAt);
  const days = Number(shelfDays);
  const shelf = Number.isFinite(days) ? days : DEFAULT_SHELF_DAYS;
  return new Date(start.getTime() + shelf * MS_PER_DAY);
}

function isExpired(collectedAt, now, shelfDays = DEFAULT_SHELF_DAYS) {
  return new Date(now).getTime() >= expiresOn(collectedAt, shelfDays).getTime();
}

function daysOfStock(onHand, avgDailyDemand) {
  const demand = Number(avgDailyDemand);
  if (!demand) return Infinity;
  return Number(onHand) / demand;
}

function lotExpiryDate(lot, shelfDays = DEFAULT_SHELF_DAYS) {
  if (lot.expiresAt) return new Date(lot.expiresAt);
  if (lot.collectedAt) return expiresOn(lot.collectedAt, shelfDays);
  return null;
}

// Non-expired lots first (earliest expiry first). Undated lots never expire
// and sort last among good stock. Expired lots follow, also by expiry.
function fifoOrder(lots, now) {
  const nowMs = new Date(now == null ? Date.now() : now).getTime();
  const annotated = (lots || []).map((lot, index) => {
    const exp = lotExpiryDate(lot);
    const expired = exp ? nowMs >= exp.getTime() : false;
    const sortKey = exp ? exp.getTime() : Number.POSITIVE_INFINITY;
    return { lot, expired, sortKey, index };
  });

  annotated.sort((a, b) => {
    if (a.expired !== b.expired) return a.expired ? 1 : -1;
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
    return a.index - b.index;
  });

  return annotated.map((item) => item.lot);
}

module.exports = {
  COMPATIBILITY,
  DEFAULT_SHELF_DAYS,
  compatibleDonors,
  matchRank,
  expiresOn,
  isExpired,
  daysOfStock,
  lotExpiryDate,
  fifoOrder,
};
