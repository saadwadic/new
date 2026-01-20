import { up as initialSchemaUp, down as initialSchemaDown } from './migrations/001-initial-schema.js';

const runMigrations = async () => {
  try {
    console.log('🔄 Rolling back previous migrations...');
    await initialSchemaDown();

    console.log('🔄 Running database migrations...');
    await initialSchemaUp();

    console.log('✅ All migrations completed successfully');
    process.exit(0);

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
};

runMigrations();
