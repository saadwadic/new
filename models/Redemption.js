import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const Redemption = sequelize.define('Redemption', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  qr_code_id: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  customer_id: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  customer_email: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  points_rewarded: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  credit_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  },
  user_agent: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'redemptions',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at', // Explicitly map to the database column
  updatedAt: 'updated_at'  // Explicitly map to the database column
});