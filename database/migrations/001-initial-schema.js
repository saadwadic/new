import { sequelize } from '../../config/database.js';

export const up = async () => {
  try {
    console.log('🔄 Running migration: Initial Schema');

    // Create qr_codes table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS qr_codes (
        id SERIAL PRIMARY KEY,
        unique_code VARCHAR(100) UNIQUE NOT NULL,
        points INTEGER NOT NULL DEFAULT 100,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'redeemed', 'expired')),
        image_url TEXT,
        s3_key VARCHAR(500),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create redemptions table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS redemptions (
        id SERIAL PRIMARY KEY,
        qr_code_id INTEGER NOT NULL REFERENCES qr_codes(id) ON DELETE CASCADE,
        customer_id VARCHAR(50) NOT NULL,
        customer_email VARCHAR(255) NOT NULL,
        points_rewarded INTEGER NOT NULL,
        credit_amount DECIMAL(10,2) NOT NULL,
        ip_address VARCHAR(45),
        user_agent TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create points_configurations table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS points_configurations (
        id SERIAL PRIMARY KEY,
        point_value DECIMAL(10,2) NOT NULL DEFAULT 1.00,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create admin_users table
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Create indexes
    await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_qr_codes_status ON qr_codes(status);`);
    await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_qr_codes_unique_code ON qr_codes(unique_code);`);
    await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_redemptions_customer_id ON redemptions(customer_id);`);
    await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_redemptions_created_at ON redemptions(created_at);`);
    await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);`);

    console.log('✅ Initial schema migration completed');
  } catch (error) {
    console.error('❌ Initial schema migration failed:', error);
    throw error;
  }
};

export const down = async () => {
  try {
    console.log('🔄 Rolling back initial schema');

    await sequelize.query(`DROP TABLE IF EXISTS redemptions CASCADE;`);
    await sequelize.query(`DROP TABLE IF EXISTS qr_codes CASCADE;`);
    await sequelize.query(`DROP TABLE IF EXISTS points_configurations CASCADE;`);
    await sequelize.query(`DROP TABLE IF EXISTS admin_users CASCADE;`);

    console.log('✅ Initial schema rollback completed');
  } catch (error) {
    console.error('❌ Initial schema rollback failed:', error);
    throw error;
  }
};
