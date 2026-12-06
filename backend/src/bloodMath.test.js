const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  compatibleDonors,
  matchRank,
  expiresOn,
  isExpired,
  daysOfStock,
  fifoOrder,
  COMPATIBILITY,
} = require('./services/bloodMath');

describe('compatibleDonors / matchRank', () => {
  it('returns the whole-blood donor list for a recipient', () => {
    assert.deepEqual(compatibleDonors('O-'), ['O-']);
    assert.deepEqual(compatibleDonors('O+'), ['O-', 'O+']);
    assert.deepEqual(compatibleDonors('A+'), ['O-', 'O+', 'A-', 'A+']);
    assert.deepEqual(compatibleDonors('AB+'), COMPATIBILITY['AB+']);
  });

  it('does not let callers mutate the internal table', () => {
    const donors = compatibleDonors('B+');
    donors.push('XX');
    assert.deepEqual(compatibleDonors('B+'), ['O-', 'O+', 'B-', 'B+']);
  });

  it('ranks exact matches above compatible, incompatible as 0', () => {
    assert.equal(matchRank('O+', 'O+'), 2);
    assert.equal(matchRank('O-', 'O+'), 1);
    assert.equal(matchRank('A+', 'O+'), 0);
    assert.equal(matchRank('O-', 'AB+'), 1);
    assert.equal(matchRank('AB+', 'AB+'), 2);
    assert.equal(matchRank('A+', 'B-'), 0);
  });
});

describe('expiry (42-day shelf)', () => {
  const collected = new Date('2026-01-01T00:00:00.000Z');

  it('expiresOn is collectedAt + 42 days', () => {
    const exp = expiresOn(collected, 42);
    assert.equal(exp.toISOString(), '2026-02-12T00:00:00.000Z');
  });

  it('isExpired is false before the shelf elapses and true at/after', () => {
    assert.equal(isExpired(collected, new Date('2026-02-11T23:59:59.000Z'), 42), false);
    assert.equal(isExpired(collected, new Date('2026-02-12T00:00:00.000Z'), 42), true);
    assert.equal(isExpired(collected, new Date('2026-03-01T00:00:00.000Z'), 42), true);
  });

  it('defaults shelf life to 42 days', () => {
    assert.equal(expiresOn(collected).toISOString(), expiresOn(collected, 42).toISOString());
  });
});

describe('daysOfStock', () => {
  it('divides on-hand by average daily demand', () => {
    assert.equal(daysOfStock(10, 2), 5);
    assert.equal(daysOfStock(7, 2), 3.5);
  });

  it('returns Infinity when demand is 0', () => {
    assert.equal(daysOfStock(10, 0), Infinity);
    assert.equal(daysOfStock(0, 0), Infinity);
  });
});

describe('fifoOrder', () => {
  const now = new Date('2026-02-01T00:00:00.000Z');

  it('puts non-expired lots first, earliest expiry first', () => {
    const lots = [
      { id: 3, collectedAt: '2025-12-01T00:00:00.000Z', units: 1 }, // expired Jan 12
      { id: 2, collectedAt: '2026-01-20T00:00:00.000Z', units: 3 }, // expires Mar 3
      { id: 1, collectedAt: '2026-01-01T00:00:00.000Z', units: 2 }, // expires Feb 12
    ];
    assert.deepEqual(fifoOrder(lots, now).map((lot) => lot.id), [1, 2, 3]);
  });

  it('uses expiresAt when present and keeps undated lots last among good stock', () => {
    const lots = [
      { id: 'manual', collectedAt: null, expiresAt: null, units: 4 },
      { id: 'soon', collectedAt: '2026-01-01T00:00:00.000Z', expiresAt: '2026-02-12T00:00:00.000Z', units: 2 },
      { id: 'later', collectedAt: '2026-01-15T00:00:00.000Z', expiresAt: '2026-02-26T00:00:00.000Z', units: 1 },
    ];
    assert.deepEqual(fifoOrder(lots, now).map((lot) => lot.id), ['soon', 'later', 'manual']);
  });
});
