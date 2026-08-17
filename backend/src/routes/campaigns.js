const express = require('express');
const { Campaign, Appointment } = require('../models');
const { logActivity } = require('../services/activityService');
const { appointmentsWithSlots, sendAppointmentIcs } = require('../services/appointmentService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    const campaigns = await Campaign.findAll({
      where,
      order: [['scheduledAt', 'ASC']],
    });
    res.json(campaigns);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const campaign = await Campaign.create(req.body);
    await logActivity('campaign_created', `Blood drive scheduled: ${campaign.name} in ${campaign.city}`, { campaignId: campaign.id });
    res.status(201).json(campaign);
  } catch (err) {
    if (err.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

router.get('/:id/appointments', async (req, res, next) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    const payload = await appointmentsWithSlots(campaign);
    res.json({ campaign, ...payload });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/appointments/:apptId/ics', async (req, res, next) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    const appointment = await Appointment.findByPk(req.params.apptId);
    if (!appointment || Number(appointment.campaignId) !== Number(campaign.id)) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    sendAppointmentIcs(res, appointment, campaign);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/appointments', async (req, res, next) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    if (campaign.status === 'cancelled' || campaign.status === 'completed') {
      return res.status(409).json({ error: `Cannot book a ${campaign.status} campaign` });
    }

    const { name, email, slot } = req.body || {};
    if (!name || !email || !slot) {
      return res.status(400).json({ error: 'name, email, and slot are required' });
    }

    const appointment = await Appointment.create({
      campaignId: campaign.id,
      name,
      email,
      slot: new Date(slot),
      status: 'booked',
    });

    await logActivity(
      'appointment_booked',
      `${name} booked ${campaign.name} at ${new Date(appointment.slot).toISOString()}`,
      { campaignId: campaign.id, appointmentId: appointment.id },
    );

    res.status(201).json(appointment);
  } catch (err) {
    if (err.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    await campaign.update(req.body);
    res.json(campaign);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const campaign = await Campaign.findByPk(req.params.id);
    if (!campaign) return res.status(404).json({ error: 'Campaign not found' });
    await campaign.destroy();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

module.exports = router;