const { sequelize, InventoryLot, BloodInventory } = require('../models');
const {
  DEFAULT_SHELF_DAYS,
  expiresOn,
  fifoOrder,
  lotExpiryDate,
} = require('./bloodMath');

const EXPIRING_SOON_DAYS = 7;
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function lotIsExpired(lot, now = new Date()) {
  const exp = lotExpiryDate(lot);
  if (!exp) return false;
  return new Date(now).getTime() >= exp.getTime();
}

function lotIsExpiringSoon(lot, now = new Date(), withinDays = EXPIRING_SOON_DAYS) {
  if (lotIsExpired(lot, now)) return false;
  const exp = lotExpiryDate(lot);
  if (!exp) return false;
  return exp.getTime() - new Date(now).getTime() <= withinDays * 24 * 60 * 60 * 1000;
}

function serializeLot(lot, now = new Date()) {
  const json = typeof lot.toJSON === 'function' ? lot.toJSON() : { ...lot };
  const expiresAt = lotExpiryDate(lot);
  return {
    ...json,
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
    expired: lotIsExpired(lot, now),
    expiringSoon: lotIsExpiringSoon(lot, now),
  };
}

async function syncInventoryUnits(bloodGroup, { transaction } = {}) {
  const lots = await InventoryLot.findAll({ where: { bloodGroup }, transaction });
  const now = new Date();
  const units = lots.reduce((sum, lot) => sum + (lotIsExpired(lot, now) ? 0 : lot.units), 0);

  let row = await BloodInventory.findOne({ where: { bloodGroup }, transaction });
  if (!row) row = await BloodInventory.create({ bloodGroup, units: 0 }, { transaction });
  if (row.units !== units) await row.update({ units }, { transaction });
  return row;
}

async function syncAllInventory({ transaction } = {}) {
  const [rows, lots] = await Promise.all([
    BloodInventory.findAll({ transaction }),
    InventoryLot.findAll({ attributes: ['bloodGroup'], transaction }),
  ]);
  const groups = new Set(BLOOD_GROUPS);
  rows.forEach((row) => groups.add(row.bloodGroup));
  lots.forEach((lot) => groups.add(lot.bloodGroup));

  const result = [];
  for (const group of groups) {
    result.push(await syncInventoryUnits(group, { transaction }));
  }
  return result;
}

// Existing DBs have BloodInventory totals but no lots. One-time copy into
// undated manual lots so FIFO and expiry math have something to work with.
async function backfillLotsFromTotals() {
  const lotCount = await InventoryLot.count();
  if (lotCount > 0) return 0;

  const rows = await BloodInventory.findAll();
  let created = 0;
  for (const row of rows) {
    if (row.units > 0) {
      await InventoryLot.create({
        bloodGroup: row.bloodGroup,
        units: row.units,
        collectedAt: null,
        expiresAt: null,
        source: 'manual',
      });
      created += 1;
    }
  }
  return created;
}

async function createDatedLot({ bloodGroup, units, collectedAt, source = 'donation' }) {
  const collected = collectedAt ? new Date(collectedAt) : new Date();
  const lot = await InventoryLot.create({
    bloodGroup,
    units,
    collectedAt: collected,
    expiresAt: expiresOn(collected, DEFAULT_SHELF_DAYS),
    source,
  });
  const inventory = await syncInventoryUnits(bloodGroup);
  return { lot, inventory };
}

async function addManualUnits(bloodGroup, units) {
  const existing = await InventoryLot.findOne({
    where: { bloodGroup, source: 'manual', collectedAt: null },
  });
  if (existing) {
    await existing.update({ units: existing.units + units });
  } else {
    await InventoryLot.create({
      bloodGroup,
      units,
      collectedAt: null,
      expiresAt: null,
      source: 'manual',
    });
  }
  return syncInventoryUnits(bloodGroup);
}

async function deductFifoInTransaction(bloodGroup, unitsNeeded, allowPartial, t) {
  const found = await InventoryLot.findAll({ where: { bloodGroup }, transaction: t });
  const lots = [];
  for (let i = 0; i < found.length; i += 1) {
    lots.push(await found[i].reload({ transaction: t }));
  }

  const now = new Date();
  const good = fifoOrder(lots, now).filter((lot) => !lotIsExpired(lot, now) && lot.units > 0);
  const available = good.reduce((sum, lot) => sum + lot.units, 0);

  if (!allowPartial && available < unitsNeeded) {
    return { ok: false, available, needed: unitsNeeded };
  }

  let remaining = Math.min(unitsNeeded, available);
  const deducted = remaining;
  for (let i = 0; i < good.length && remaining > 0; i += 1) {
    const lot = good[i];
    const take = Math.min(lot.units, remaining);
    const left = lot.units - take;
    if (left === 0) await lot.destroy({ transaction: t });
    else await lot.update({ units: left }, { transaction: t });
    remaining -= take;
  }

  const inventory = await syncInventoryUnits(bloodGroup, { transaction: t });
  return { ok: true, available, needed: unitsNeeded, deducted, inventory };
}

// All lot writes happen under one Sequelize 3 transaction. A crash mid-loop
// rolls back so we never leave a partial FIFO deduct committed.
async function deductFifo(bloodGroup, unitsNeeded, { allowPartial = false, transaction } = {}) {
  if (transaction) {
    return deductFifoInTransaction(bloodGroup, unitsNeeded, allowPartial, transaction);
  }
  return sequelize.transaction(function (t) {
    return deductFifoInTransaction(bloodGroup, unitsNeeded, allowPartial, t);
  });
}

async function sweepExpiredInTransaction(t) {
  const lots = await InventoryLot.findAll({ transaction: t });
  const now = new Date();
  let lotsExpired = 0;
  let unitsWrittenOff = 0;

  for (let i = 0; i < lots.length; i += 1) {
    const lot = await lots[i].reload({ transaction: t });
    if (!lotIsExpired(lot, now) || lot.units <= 0) continue;
    unitsWrittenOff += lot.units;
    lotsExpired += 1;
    await lot.destroy({ transaction: t });
  }

  const inventory = await syncAllInventory({ transaction: t });
  return { lotsExpired, unitsWrittenOff, inventory };
}

async function sweepExpiredLots({ transaction } = {}) {
  if (transaction) return sweepExpiredInTransaction(transaction);
  return sequelize.transaction(function (t) {
    return sweepExpiredInTransaction(t);
  });
}

async function listLots(bloodGroup) {
  const where = bloodGroup ? { bloodGroup } : {};
  const lots = await InventoryLot.findAll({
    where,
    order: [['id', 'ASC']],
  });
  const now = new Date();
  return fifoOrder(lots, now).map((lot) => serializeLot(lot, now));
}

async function expiryStatsByGroup(now = new Date()) {
  const lots = await InventoryLot.findAll();
  const stats = {};
  BLOOD_GROUPS.forEach((g) => {
    stats[g] = { units: 0, expiringSoon: 0, expired: 0 };
  });
  lots.forEach((lot) => {
    if (!stats[lot.bloodGroup]) {
      stats[lot.bloodGroup] = { units: 0, expiringSoon: 0, expired: 0 };
    }
    const bucket = stats[lot.bloodGroup];
    if (lotIsExpired(lot, now)) bucket.expired += lot.units;
    else {
      bucket.units += lot.units;
      if (lotIsExpiringSoon(lot, now)) bucket.expiringSoon += lot.units;
    }
  });
  return stats;
}

module.exports = {
  EXPIRING_SOON_DAYS,
  lotIsExpired,
  lotIsExpiringSoon,
  serializeLot,
  syncInventoryUnits,
  syncAllInventory,
  backfillLotsFromTotals,
  createDatedLot,
  addManualUnits,
  deductFifo,
  sweepExpiredLots,
  listLots,
  expiryStatsByGroup,
};
