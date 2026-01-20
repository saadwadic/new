import { sequelize } from '../config/database.js';
import { QRCode } from './QRCode.js';
import { Redemption } from './Redemption.js';
import { PointsConfig } from './PointsConfig.js';
import { AdminUser } from './AdminUser.js';

// Define relationships
QRCode.hasMany(Redemption, { foreignKey: 'qr_code_id', as: 'redemptions' });
Redemption.belongsTo(QRCode, { foreignKey: 'qr_code_id', as: 'qr_code' });

export {
  sequelize,
  QRCode,
  Redemption,
  PointsConfig,
  AdminUser
};