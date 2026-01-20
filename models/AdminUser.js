import { DataTypes } from 'sequelize';
import { sequelize } from '../config/database.js';
import bcrypt from 'bcryptjs';

export const AdminUser = sequelize.define('AdminUser', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    unique: true
  },
  password: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('admin', 'staff'),
    defaultValue: 'staff'
  }
}, {
  tableName: 'admin_users',
  timestamps: true,
  underscored: true,
  hooks: {
    beforeCreate: async (adminUser) => {
      if (adminUser.password) {
        adminUser.password = await bcrypt.hash(adminUser.password, 12);
      }
    },
    beforeUpdate: async (adminUser) => {
      if (adminUser.changed('password')) {
        adminUser.password = await bcrypt.hash(adminUser.password, 12);
      }
    }
  }
});

AdminUser.prototype.validatePassword = async function(password) {
  return await bcrypt.compare(password, this.password);
};