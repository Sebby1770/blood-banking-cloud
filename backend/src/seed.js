require('dotenv').config();
const { sequelize, Donor, Hospital, BloodInventory, Donation, BloodRequest, Alert, ActivityLog, Settings, Campaign, InventoryLot, Appointment } = require('./models');
const { logActivity } = require('./services/activityService');
const { expiresOn } = require('./services/bloodMath');

const DONORS = [
  { name: 'Asha Patel', email: 'asha@example.com', phone: '+91-9000000001', bloodGroup: 'O+', city: 'Mumbai' },
  { name: 'Ben Carter', email: 'ben@example.com', phone: '+1-555-0102', bloodGroup: 'A+', city: 'New York' },
  { name: 'Chen Wei', email: 'chen@example.com', phone: '+86-13800000003', bloodGroup: 'B+', city: 'Shanghai' },
  { name: 'Divya Rao', email: 'divya@example.com', phone: '+91-9000000004', bloodGroup: 'AB+', city: 'Mumbai' },
  { name: 'Eli Goldberg', email: 'eli@example.com', phone: '+1-555-0105', bloodGroup: 'O-', city: 'New York' },
  { name: 'Farah Khan', email: 'farah@example.com', phone: '+92-3000000006', bloodGroup: 'A-', city: 'Karachi' },
  { name: 'Gabriel Silva', email: 'gabriel@example.com', phone: '+55-11000000007', bloodGroup: 'B-', city: 'Sao Paulo' },
  { name: 'Hana Sato', email: 'hana@example.com', phone: '+81-9000000008', bloodGroup: 'AB-', city: 'Tokyo' },
];

const HOSPITALS = [
  { name: 'City General Hospital', city: 'Mumbai', contactEmail: 'ops@citygeneral.example', contactPhone: '+91-2200000001' },
  { name: 'Mercy Medical Center', city: 'New York', contactEmail: 'ops@mercymed.example', contactPhone: '+1-555-9000' },
  { name: 'Sunrise Clinic', city: 'Mumbai', contactEmail: 'ops@sunrise.example', contactPhone: '+91-2200000002' },
];

const INVENTORY = [
  { bloodGroup: 'A+', units: 12 },
  { bloodGroup: 'A-', units: 4 },
  { bloodGroup: 'B+', units: 9 },
  { bloodGroup: 'B-', units: 2 },
  { bloodGroup: 'AB+', units: 6 },
  { bloodGroup: 'AB-', units: 1 },
  { bloodGroup: 'O+', units: 18 },
  { bloodGroup: 'O-', units: 3 },
];

(async () => {
  try {
    await sequelize.sync({ force: true });
    console.log('[seed] schema rebuilt');

    const now = new Date();
    const daysAgo = (n) => {
      const d = new Date(now);
      d.setDate(d.getDate() - n);
      return d;
    };

    await Donor.bulkCreate(DONORS);
    await Hospital.bulkCreate(HOSPITALS);
    const donors = await Donor.findAll({ order: [['id', 'ASC']] });
    const hospitals = await Hospital.findAll({ order: [['id', 'ASC']] });
    await BloodInventory.bulkCreate(INVENTORY);

    const lotRows = [
      { bloodGroup: 'A+', units: 8, collectedAt: daysAgo(10) },
      { bloodGroup: 'A+', units: 4, collectedAt: daysAgo(38) },
      { bloodGroup: 'A-', units: 4, collectedAt: daysAgo(39) },
      { bloodGroup: 'B+', units: 9, collectedAt: daysAgo(14) },
      { bloodGroup: 'B-', units: 2, collectedAt: daysAgo(5) },
      { bloodGroup: 'AB+', units: 6, collectedAt: daysAgo(20) },
      { bloodGroup: 'AB-', units: 1, collectedAt: daysAgo(40) },
      { bloodGroup: 'O+', units: 12, collectedAt: daysAgo(8) },
      { bloodGroup: 'O+', units: 6, collectedAt: daysAgo(36) },
      { bloodGroup: 'O-', units: 3, collectedAt: daysAgo(3) },
      { bloodGroup: 'O+', units: 2, collectedAt: daysAgo(50) },
      { bloodGroup: 'A-', units: 1, collectedAt: daysAgo(45) },
    ].map((lot) => ({
      ...lot,
      expiresAt: expiresOn(lot.collectedAt, 42),
      source: 'seed',
    }));
    await InventoryLot.bulkCreate(lotRows);

    await Settings.bulkCreate([
      { key: 'lowStockThreshold', value: '5' },
      { key: 'donationCooldownDays', value: '56' },
      { key: 'organizationName', value: 'Blood Bank Cloud' },
      { key: 'alertEmail', value: 'alerts@bloodbank.example' },
    ]);

    const past = (monthsAgo) => new Date(now.getFullYear(), now.getMonth() - monthsAgo, 15);
    const sample = [];
    donors.forEach((d, idx) => {
      sample.push({ donorId: d.id, bloodGroup: d.bloodGroup, units: 1, donatedAt: past(idx % 6) });
      if (idx % 2 === 0) {
        sample.push({ donorId: d.id, bloodGroup: d.bloodGroup, units: 1, donatedAt: past((idx + 2) % 6) });
      }
    });
    await Donation.bulkCreate(sample);

    await BloodRequest.bulkCreate([
      { patientName: 'Raj Mehta', bloodGroup: 'O+', unitsNeeded: 2, urgency: 'critical', status: 'matched', hospitalId: hospitals[0].id },
      { patientName: 'Sarah Chen', bloodGroup: 'A-', unitsNeeded: 1, urgency: 'high', status: 'open', hospitalId: hospitals[1].id },
      { patientName: 'Omar Hassan', bloodGroup: 'B+', unitsNeeded: 3, urgency: 'medium', status: 'open', hospitalId: hospitals[2].id },
      { patientName: 'Lisa Park', bloodGroup: 'AB-', unitsNeeded: 1, urgency: 'low', status: 'fulfilled', hospitalId: hospitals[0].id, fulfilledAt: daysAgo(2) },
      { patientName: 'Priya Shah', bloodGroup: 'O+', unitsNeeded: 3, urgency: 'medium', status: 'fulfilled', hospitalId: hospitals[0].id, createdAt: daysAgo(5), updatedAt: daysAgo(4), fulfilledAt: daysAgo(4) },
      { patientName: 'James Wu', bloodGroup: 'A+', unitsNeeded: 2, urgency: 'high', status: 'fulfilled', hospitalId: hospitals[1].id, createdAt: daysAgo(12), updatedAt: daysAgo(11), fulfilledAt: daysAgo(11) },
      { patientName: 'Nora Ali', bloodGroup: 'B+', unitsNeeded: 1, urgency: 'low', status: 'fulfilled', hospitalId: hospitals[2].id, createdAt: daysAgo(8), updatedAt: daysAgo(7), fulfilledAt: daysAgo(7) },
    ]);

    await Alert.bulkCreate([
      { type: 'low_stock', subject: 'Low blood stock: AB-', message: 'AB- inventory at 1 unit. Threshold: 5.', bloodGroup: 'AB-', deliveredVia: 'console' },
      { type: 'low_stock', subject: 'Low blood stock: B-', message: 'B- inventory at 2 units. Threshold: 5.', bloodGroup: 'B-', deliveredVia: 'console' },
      { type: 'new_request', subject: 'New critical request for O+', message: 'Patient Raj Mehta needs 2 units of O+.', bloodGroup: 'O+', deliveredVia: 'console', read: true },
    ]);

    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await Campaign.bulkCreate([
      { name: 'Mumbai O+ Drive', city: 'Mumbai', bloodGroup: 'O+', targetUnits: 20, scheduledAt: nextWeek, status: 'active' },
      { name: 'NYC Universal Drive', city: 'New York', bloodGroup: 'any', targetUnits: 30, scheduledAt: nextMonth, status: 'planned' },
    ]);
    const campaigns = await Campaign.findAll({ order: [['id', 'ASC']] });

    const slotBase = new Date(nextWeek.getFullYear(), nextWeek.getMonth(), nextWeek.getDate(), 17, 0, 0, 0);
    await Appointment.create({
      campaignId: campaigns[0].id,
      name: 'Asha Patel',
      email: 'asha@example.com',
      slot: slotBase,
      status: 'booked',
    });

    await logActivity('donor_registered', 'Blood Bank Cloud initialized with sample data');
    await logActivity('request_created', 'Critical request for Raj Mehta (O+)', { requestId: 1 });

    console.log(`[seed] ${donors.length} donors, ${hospitals.length} hospitals, ${INVENTORY.length} inventory rows, ${lotRows.length} lots, ${sample.length} donations, 7 requests, 3 alerts, 1 appointment`);
    process.exit(0);
  } catch (err) {
    console.error('[seed] failed:', err);
    process.exit(1);
  }
})();