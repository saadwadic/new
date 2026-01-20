import { sequelize } from '../config/database.js';
import { QRCode, Redemption, PointsConfig, AdminUser } from '../models/index.js';

const seedDatabase = async () => {
  try {
    console.log('🔄 Starting database seeding...');

    // Sync all models
    await sequelize.sync({ force: true });
    console.log('✅ Database synced');

    // Create default points configuration
    await PointsConfig.create({
      point_value: 1.00,
      is_active: true
    });
    console.log('✅ Default points configuration created');

    // Create admin user
    await AdminUser.create({
      name: 'Super Admin',
      email: 'admin@terpz.com',
      password: 'admin123',
      role: 'admin'
    });
    console.log('✅ Admin user created: admin@terpz.com / admin123');
    
    process.exit(0);

  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    process.exit(1);
  }
};

seedDatabase();