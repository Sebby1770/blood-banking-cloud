const express = require('express');
const { BloodInventory } = require('../models');
const notify = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const {
  syncAllInventory,
  addManualUnits,
  deductFifo,
  sweepExpiredLots,
  listLots,
  expiryStatsByGroup,
} = require('../services/inventoryService');

const router = express.Router();

const THRESHOLD = () => parseInt(process.env.LOW_STOCK_THRESHOLD || '5', 10);

function decorate(row, stats, threshold) {
  const extra = stats[row.bloodGroup] || { units: row.units, expiringSoon: 0, expired: 0 };
  const units = extra.units;
  return {
    ...row.toJSON(),
    units,
    expiringSoon: extra.expiringSoon,
    expired: extra.expired,
    status: units < threshold ? 'low' : units < threshold * 2 ? 'moderate' : 'healthy',
    threshold,
  };
}

router.get('/lots', async (req, res, next) => {
  try {
    const lots = await listLots(req.query.bloodGroup || null);
    res.json(lots);
  } catch (err) {
    next(err);
  }
});

router.get('/', async (_req, res, next) => {
  try {
    await syncAllInventory();
    const [inv, stats] = await Promise.all([
      BloodInventory.findAll({ order: [['bloodGroup', 'ASC']] }),
      expiryStatsByGroup(),
    ]);
    const threshold = THRESHOLD();
    res.json(inv.map((row) => decorate(row, stats, threshold)));
  } catch (err) {
    next(err);
  }
});

// Existing { bloodGroup, delta } contract is unchanged.
// +delta merges into an undated source=manual lot (never expires).
// -delta deducts FIFO from non-expired lots (earliest expiry first).
// BloodInventory.units is always the sum of non-expired lots.
router.post('/adjust', async (req, res, next) => {
  try {
    const { bloodGroup, delta } = req.body;
    if (!bloodGroup || typeof delta !== 'number') {
      return res.status(400).json({ error: 'bloodGroup and numeric delta are required' });
    }

    let row = await BloodInventory.findOne({ where: { bloodGroup } });
    if (!row) row = await BloodInventory.create({ bloodGroup, units: 0 });

    if (delta > 0) {
      row = await addManualUnits(bloodGroup, delta);
    } else if (delta < 0) {
      const result = await deductFifo(bloodGroup, Math.abs(delta), { allowPartial: true });
      row = result.inventory;
    } else {
      row = await BloodInventory.findOne({ where: { bloodGroup } });
    }

    const stats = await expiryStatsByGroup();
    const payload = decorate(row, stats, THRESHOLD());

    if (payload.units < THRESHOLD()) {
      await notify.lowStockAlert(bloodGroup, payload.units, THRESHOLD());
    }

    await logActivity(
      'inventory_adjusted',
      `${bloodGroup}: ${delta > 0 ? '+' : ''}${delta} units (now ${payload.units})`,
      { bloodGroup, delta, newUnits: payload.units },
    );

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post('/sweep', async (_req, res, next) => {
  try {
    const result = await sweepExpiredLots();
    await logActivity(
      'lots_expired',
      `Wrote off ${result.unitsWrittenOff} expired unit(s) from ${result.lotsExpired} lot(s)`,
      { lotsExpired: result.lotsExpired, unitsWrittenOff: result.unitsWrittenOff },
    );

    const stats = await expiryStatsByGroup();
    const threshold = THRESHOLD();
    res.json({
      lotsExpired: result.lotsExpired,
      unitsWrittenOff: result.unitsWrittenOff,
      inventory: result.inventory.map((row) => decorate(row, stats, threshold)),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/check-thresholds', async (_req, res, next) => {
  try {
    const all = await syncAllInventory();
    const low = all.filter((r) => r.units < THRESHOLD());
    await Promise.all(low.map((r) => notify.lowStockAlert(r.bloodGroup, r.units, THRESHOLD())));
    res.json({ alertsSent: low.length, lowStock: low, threshold: THRESHOLD() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
