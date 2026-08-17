const { DataTypes } = require('sequelize');
const { sequelize } = require('../db');

// One row per blood group. `units` is the sum of non-expired InventoryLots.
const BloodInventory = sequelize.define('BloodInventory', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  bloodGroup: {
    type: DataTypes.ENUM('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'),
    allowNull: false,
    unique: true,
  },
  units: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
});

module.exports = BloodInventory;
