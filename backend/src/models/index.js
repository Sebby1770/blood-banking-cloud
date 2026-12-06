const { DataTypes } = require('sequelize');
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

// sequelize.sync() will not add columns to an existing SQLite file.
async function ensureFulfilledAtColumn() {
  try {
    const qi = sequelize.getQueryInterface();
    const desc = await qi.describeTable('BloodRequests');
    if (desc && !desc.fulfilledAt) {
      await qi.addColumn('BloodRequests', 'fulfilledAt', {
        type: DataTypes.DATE,
        allowNull: true,
      });
    }
  } catch (_err) {
    // Table is created by sync() with the column on a fresh database.
  }
}

module.exports = {
  sequelize,
  ensureFulfilledAtColumn,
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
