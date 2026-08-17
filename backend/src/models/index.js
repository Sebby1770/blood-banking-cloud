const { sequelize } = require('../db');
const Donor = require('./Donor');
const Hospital = require('./Hospital');
const BloodInventory = require('./BloodInventory');
const BloodRequest = require('./BloodRequest');
const Donation = require('./Donation');
const ActivityLog = require('./ActivityLog');
const Alert = require('./Alert');
const Settings = require('./Settings');
const Campaign = require('./Campaign');
const InventoryLot = require('./InventoryLot');
const Appointment = require('./Appointment');

// Associations
Hospital.hasMany(BloodRequest, { foreignKey: 'hospitalId', as: 'requests' });
BloodRequest.belongsTo(Hospital, { foreignKey: 'hospitalId', as: 'hospital' });

Donor.hasMany(Donation, { foreignKey: 'donorId', as: 'donations' });
Donation.belongsTo(Donor, { foreignKey: 'donorId', as: 'donor' });

Campaign.hasMany(Appointment, { foreignKey: 'campaignId', as: 'appointments' });
Appointment.belongsTo(Campaign, { foreignKey: 'campaignId', as: 'campaign' });

// Sequelize 3 uses findById; later code (and this app) calls findByPk.
const models = [
  Donor, Hospital, BloodInventory, BloodRequest, Donation,
  ActivityLog, Alert, Settings, Campaign, InventoryLot, Appointment,
];
models.forEach((model) => {
  if (typeof model.findByPk !== 'function' && typeof model.findById === 'function') {
    model.findByPk = function findByPk(id, options) {
      return model.findById(id, options);
    };
  }
});

module.exports = {
  sequelize,
  Donor,
  Hospital,
  BloodInventory,
  BloodRequest,
  Donation,
  ActivityLog,
  Alert,
  Settings,
  Campaign,
  InventoryLot,
  Appointment,
};
