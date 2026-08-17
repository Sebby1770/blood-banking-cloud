const express = require('express');
const { Appointment, Campaign } = require('../models');
const { sendAppointmentIcs } = require('../services/appointmentService');

const router = express.Router();

async function sendById(req, res, next, rawId) {
  try {
    const appointment = await Appointment.findByPk(rawId, {
      include: [{ model: Campaign, as: 'campaign' }],
    });
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });
    sendAppointmentIcs(res, appointment, appointment.campaign);
  } catch (err) {
    next(err);
  }
}

// GET /api/appointments/:id/ics  and  GET /api/appointments/:id.ics
router.get('/:id/ics', (req, res, next) => sendById(req, res, next, req.params.id));

router.get('/:file', (req, res, next) => {
  const match = String(req.params.file).match(/^(\d+)\.ics$/i);
  if (!match) return res.status(404).json({ error: 'Not found' });
  return sendById(req, res, next, match[1]);
});

module.exports = router;
