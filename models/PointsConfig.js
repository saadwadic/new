import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const PointsConfig = sequelize.define('PointsConfig', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  point_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 1.00
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  }
}, {
  tableName: 'points_configurations',
  timestamps: true,
  underscored: true
});