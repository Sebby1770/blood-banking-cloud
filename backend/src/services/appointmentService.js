const { Appointment, Campaign } = require('../models');

const EVENING_HOURS = [17, 18, 19];

function generatedSlots(campaign) {
  const base = new Date(campaign.scheduledAt);
  return EVENING_HOURS.map((hour) => {
    const slot = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour, 0, 0, 0);
    return slot.toISOString();
  });
}

async function listAppointments(campaignId) {
  return Appointment.findAll({
    where: { campaignId },
    order: [['slot', 'ASC'], ['id', 'ASC']],
  });
}

async function appointmentsWithSlots(campaign) {
  const appointments = await listAppointments(campaign.id);
  const bookedBySlot = {};
  appointments.forEach((row) => {
    if (row.status !== 'booked') return;
    const key = new Date(row.slot).toISOString();
    bookedBySlot[key] = (bookedBySlot[key] || 0) + 1;
  });

  const slots = generatedSlots(campaign).map((at) => ({
    at,
    booked: bookedBySlot[at] || 0,
  }));

  return { appointments, slots };
}

module.exports = { EVENING_HOURS, generatedSlots, listAppointments, appointmentsWithSlots };
