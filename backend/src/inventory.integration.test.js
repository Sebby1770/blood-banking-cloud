'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const tmpDb = path.join(os.tmpdir(), `bbc-inventory-${process.pid}-${Date.now()}.sqlite`);
process.env.DATABASE_URL = `sqlite:${tmpDb}`;

const { sequelize, InventoryLot, BloodInventory } = require('./models');
const { createDatedLot, deductFifo } = require('./services/inventoryService');

const MS_PER_DAY = 24 * 60 * 60 * 1000;

async function remainingUnits(bloodGroup) {
  const lots = await InventoryLot.findAll({ where: { bloodGroup } });
  return lots.reduce((sum, lot) => sum + lot.units, 0);
}

describe('inventory FIFO (sqlite)', () => {
  before(async () => {
    await sequelize.sync({ force: true });
  });

  after(async () => {
    await sequelize.close();
    [tmpDb, `${tmpDb}-journal`, `${tmpDb}-wal`, `${tmpDb}-shm`].forEach((file) => {
      try { fs.unlinkSync(file); } catch (_err) { /* ignore */ }
    });
  });

  it('createDatedLot then deductFifo exact amount leaves remaining units', async () => {
    const { lot } = await createDatedLot({
      bloodGroup: 'O+',
      units: 5,
      collectedAt: new Date(),
    });
    assert.equal(lot.units, 5);

    const result = await deductFifo('O+', 3);
    assert.equal(result.ok, true);
    assert.equal(result.deducted, 3);
    assert.equal(result.needed, 3);
    assert.equal(result.inventory.units, 2);
    assert.equal(await remainingUnits('O+'), 2);
  });

  it('deduct more than available returns ok:false and leaves units unchanged', async () => {
    const { lot } = await createDatedLot({
      bloodGroup: 'A+',
      units: 2,
      collectedAt: new Date(),
    });

    const result = await deductFifo('A+', 10);
    assert.equal(result.ok, false);
    assert.equal(result.available, 2);
    assert.equal(result.needed, 10);

    const still = await InventoryLot.findByPk(lot.id);
    assert.ok(still);
    assert.equal(still.units, 2);
    assert.equal(await remainingUnits('A+'), 2);

    const inv = await BloodInventory.findOne({ where: { bloodGroup: 'A+' } });
    assert.equal(inv.units, 2);
  });

  it('does not deduct an expired lot collected 50 days ago', async () => {
    const collected = new Date(Date.now() - 50 * MS_PER_DAY);
    const { lot, inventory } = await createDatedLot({
      bloodGroup: 'B+',
      units: 4,
      collectedAt: collected,
    });
    assert.equal(inventory.units, 0);

    const result = await deductFifo('B+', 1);
    assert.equal(result.ok, false);
    assert.equal(result.available, 0);

    const still = await InventoryLot.findByPk(lot.id);
    assert.ok(still);
    assert.equal(still.units, 4);
    assert.equal(await remainingUnits('B+'), 4);

    const inv = await BloodInventory.findOne({ where: { bloodGroup: 'B+' } });
    assert.equal(inv.units, 0);
  });
});
