const express = require('express');
const { Donation, Donor } = require('../models');
const { checkDonorEligibility } = require('../services/eligibilityService');
const { getSetting } = require('../services/settingsService');
const { logActivity } = require('../services/activityService');
const notify = require('../services/notificationService');
const { createDatedLot } = require('../services/inventoryService');

const router = express.Router();
const THRESHOLD = () => parseInt(process.env.LOW_STOCK_THRESHOLD || '5', 10);

router.get('/', async (req, res, next) => {
  try {
    const where = {};
    if (req.query.bloodGroup) where.bloodGroup = req.query.bloodGroup;
    const donations = await Donation.findAll({
      where,
      include: [{ model: Donor, as: 'donor' }],
      order: [['donatedAt', 'DESC']],
      limit: Math.min(parseInt(req.query.limit || '100', 10), 500),
    });
    res.json(donations);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { donorId, units = 1 } = req.body;
    const donor = await Donor.findByPk(donorId);
    if (!donor) return res.status(404).json({ error: 'Donor not found' });

    const cooldown = await getSetting('donationCooldownDays');
    const eligibility = checkDonorEligibility(donor, cooldown);
    if (!eligibility.eligible) {
      return res.status(409).json({
        error: `Donor not eligible. Must wait ${eligibility.daysUntilEligible} more day(s).`,
        eligibility,
      });
    }

    const donatedAt = req.body.donatedAt ? new Date(req.body.donatedAt) : new Date();
    const donation = await Donation.create({
      donorId,
      bloodGroup: donor.bloodGroup,
      units,
      donatedAt,
    });

    const { lot, inventory: inv } = await createDatedLot({
      bloodGroup: donor.bloodGroup,
      units,
      collectedAt: donatedAt,
      source: 'donation',
    });
    await donor.update({ lastDonatedAt: donatedAt });

    if (inv.units < THRESHOLD()) {
      await notify.lowStockAlert(donor.bloodGroup, inv.units, THRESHOLD());
    }

    await logActivity(
      'donation',
      `${donor.name} donated ${units} unit(s) of ${donor.bloodGroup}`,
      { donorId, bloodGroup: donor.bloodGroup, units },
    );

    res.status(201).json({
      donation,
      inventory: inv,
      lot,
      eligibility: checkDonorEligibility(donor, cooldown),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;