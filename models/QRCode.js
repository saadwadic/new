import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';

export const QRCode = sequelize.define('QRCode', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  unique_code: {
    type: DataTypes.STRING(100),
    allowNull: false,
    unique: true
  },
  points: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 100
  },
  status: {
    type: DataTypes.ENUM('active', 'redeemed', 'expired'),
    defaultValue: 'active'
  },
  image_url: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  s3_key: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  tableName: 'qr_codes',
  timestamps: true,
  underscored: true,
  createdAt: 'created_at', // Explicitly map to the database column
  updatedAt: 'updated_at'  // Explicitly map to the database column
});