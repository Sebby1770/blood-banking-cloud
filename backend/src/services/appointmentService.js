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

function pad2(n) {
  return String(n).padStart(2, '0');
}

function icsUtc(date) {
  const d = new Date(date);
  return (
    d.getUTCFullYear() +
    pad2(d.getUTCMonth() + 1) +
    pad2(d.getUTCDate()) +
    'T' +
    pad2(d.getUTCHours()) +
    pad2(d.getUTCMinutes()) +
    pad2(d.getUTCSeconds()) +
    'Z'
  );
}

function icsEscape(value) {
  return String(value == null ? '' : value)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function appointmentToIcs(appointment, campaign) {
  const start = new Date(appointment.slot);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const name = campaign && campaign.name ? campaign.name : 'Blood donation';
  const location = campaign && campaign.city ? campaign.city : '';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Blood Bank Cloud//Appointments//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:appointment-${appointment.id}@blood-banking-cloud`,
    `DTSTAMP:${icsUtc(new Date())}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${icsEscape(`Blood drive: ${name}`)}`,
    `DESCRIPTION:${icsEscape(`Appointment for ${appointment.name} (${appointment.email})`)}`,
  ];
  if (location) lines.push(`LOCATION:${icsEscape(location)}`);
  lines.push(`STATUS:${appointment.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`);
  lines.push('END:VEVENT', 'END:VCALENDAR', '');
  return lines.join('\r\n');
}

function sendAppointmentIcs(res, appointment, campaign) {
  const body = appointmentToIcs(appointment, campaign);
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="appointment-${appointment.id}.ics"`);
  res.send(body);
}

module.exports = {
  EVENING_HOURS,
  generatedSlots,
  listAppointments,
  appointmentsWithSlots,
  appointmentToIcs,
  sendAppointmentIcs,
};
