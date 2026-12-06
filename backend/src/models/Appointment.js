const { DataTypes } = require('sequelize');
const { sequelize } = require('../db');

const Appointment = sequelize.define('Appointment', {
  id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
  campaignId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, validate: { isEmail: true } },
  slot: { type: DataTypes.DATE, allowNull: false },
  status: {
    type: DataTypes.ENUM('booked', 'cancelled'),
    allowNull: false,
    defaultValue: 'booked',
  },
});

module.exports = Appointment;
