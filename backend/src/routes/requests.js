const express = require('express');
const { sequelize, BloodRequest, Hospital, BloodInventory } = require('../models');
const { matchDonors } = require('../services/matchingService');
const notify = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { deductFifo, syncAllInventory } = require('../services/inventoryService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.urgency) where.urgency = req.query.urgency;
    const requests = await BloodRequest.findAll({
      where,
      include: [{ model: Hospital, as: 'hospital' }],
      order: [['createdAt', 'DESC']],
    });
    res.json(requests);
  } catch (err) {
    next(err);
  }
});

const URGENCY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

router.get('/queue', async (_req, res, next) => {
  try {
    const requests = await BloodRequest.findAll({
      where: { status: { $in: ['open', 'matched'] } },
      include: [{ model: Hospital, as: 'hospital' }],
    });

    const inventory = await syncAllInventory();
    const invMap = Object.fromEntries(inventory.map((r) => [r.bloodGroup, r.units]));

    const queue = requests
      .map((r) => ({
        ...r.toJSON(),
        canFulfill: (invMap[r.bloodGroup] || 0) >= r.unitsNeeded,
        inventoryAvailable: invMap[r.bloodGroup] || 0,
        priority: URGENCY_ORDER[r.urgency] ?? 9,
      }))
      .sort((a, b) => a.priority - b.priority || new Date(a.createdAt) - new Date(b.createdAt));

    res.json(queue);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/matches', async (req, res, next) => {
  try {
    const request = await BloodRequest.findByPk(req.params.id, {
      include: [{ model: Hospital, as: 'hospital' }],
    });
    if (!request) return res.status(404).json({ error: 'Request not found' });

    const matched = await matchDonors({
      recipientBloodGroup: request.bloodGroup,
      city: request.hospital ? request.hospital.city : null,
      limit: 20,
    });

    const inv = await BloodInventory.findOne({ where: { bloodGroup: request.bloodGroup } });
    res.json({
      request,
      matchedDonors: matched,
      inventoryAvailable: inv ? inv.units : 0,
      canFulfill: inv ? inv.units >= request.unitsNeeded : false,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const request = await BloodRequest.create(req.body);

    const hospital = await Hospital.findByPk(request.hospitalId);
    const matched = await matchDonors({
      recipientBloodGroup: request.bloodGroup,
      city: hospital ? hospital.city : null,
      limit: 10,
    });

    if (matched.length > 0) {
      await request.update({ status: 'matched' });
    }

    await notify.newRequestAlert(request, matched);
    await logActivity(
      'request_created',
      `${request.urgency} request for ${request.unitsNeeded} unit(s) of ${request.bloodGroup} — ${request.patientName}`,
      { requestId: request.id, matchedCount: matched.length },
    );

    res.status(201).json({ request, matchedDonors: matched });
  } catch (err) {
    if (err.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

router.post('/:id/fulfill', async (req, res, next) => {
  try {
    const existing = await BloodRequest.findByPk(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Request not found' });
    if (existing.status === 'fulfilled') {
      return res.status(400).json({ error: 'Request already fulfilled' });
    }
    if (existing.status === 'cancelled') {
      return res.status(400).json({ error: 'Request was cancelled' });
    }

    const result = await sequelize.transaction(function (t) {
      return existing.reload({ transaction: t }).then(function () {
        if (existing.status === 'fulfilled') {
          const err = new Error('Request already fulfilled');
          err.status = 400;
          throw err;
        }
        if (existing.status === 'cancelled') {
          const err = new Error('Request was cancelled');
          err.status = 400;
          throw err;
        }
        return deductFifo(existing.bloodGroup, existing.unitsNeeded, { transaction: t }).then(function (deducted) {
          if (!deducted.ok) {
            const err = new Error('Insufficient non-expired inventory to fulfill');
            err.status = 409;
            err.available = deducted.available;
            err.needed = existing.unitsNeeded;
            throw err;
          }
          return existing.update(
            { status: 'fulfilled', fulfilledAt: new Date() },
            { transaction: t },
          ).then(function (request) {
            return { request, inventory: deducted.inventory };
          });
        });
      });
    });

    await logActivity(
      'request_fulfilled',
      `Fulfilled request for ${result.request.patientName}: ${result.request.unitsNeeded} unit(s) of ${result.request.bloodGroup}`,
      { requestId: result.request.id },
    );

    res.json(result);
  } catch (err) {
    if (err.status === 409) {
      return res.status(409).json({
        error: err.message,
        available: err.available,
        needed: err.needed,
      });
    }
    if (err.status) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const request = await BloodRequest.findByPk(req.params.id);
    if (!request) return res.status(404).json({ error: 'Request not found' });
    if (request.status === 'fulfilled') {
      return res.status(400).json({ error: 'Cannot cancel a fulfilled request' });
    }

    await request.update({ status: 'cancelled' });
    await logActivity(
      'request_cancelled',
      `Cancelled request for ${request.patientName} (${request.bloodGroup})`,
      { requestId: request.id },
    );

    res.json(request);
  } catch (err) {
    next(err);
  }
});

module.exports = router;