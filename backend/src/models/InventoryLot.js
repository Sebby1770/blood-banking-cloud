const { DataTypes } = require('sequelize');
const { sequelize } = require('../db');

// One dated (or manual/undated) batch of units for a blood group.
// BloodInventory.units is the sum of non-expired lots for that group.
const InventoryLot = sequelize.define('InventoryLot', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  bloodGroup: {
    type: DataTypes.ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
    allowNull: false,
  },
  units: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  collectedAt: { type: DataTypes.DATE, allowNull: true },
  expiresAt: { type: DataTypes.DATE, allowNull: true },
  source: { type: DataTypes.STRING, allowNull: false, defaultValue: 'donation' },
});

module.exports = InventoryLot;
