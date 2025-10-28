require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'hrms_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
});

async function hashExistingPasswords() {
  try {
    console.log('🔄 Starting password hashing process...\n');

    // Get all users
    const result = await pool.query('SELECT user_id, email, password_hash FROM users');
    
    console.log(`📊 Found ${result.rows.length} users to process\n`);

    for (const user of result.rows) {
      // Check if password is already hashed (bcrypt hashes start with $2a$ or $2b$)
      if (user.password_hash.startsWith('$2a$') || user.password_hash.startsWith('$2b$')) {
        console.log(`✅ ${user.email} - Already hashed, skipping`);
        continue;
      }

      // Hash the plain text password
      const plainPassword = user.password_hash;
      const hashedPassword = await bcrypt.hash(plainPassword, 10);

      // Update in database
      await pool.query(
        'UPDATE users SET password_hash = $1 WHERE user_id = $2',
        [hashedPassword, user.user_id]
      );

      console.log(`🔐 ${user.email} - Password hashed successfully`);
      console.log(`   Original: ${plainPassword}`);
      console.log(`   Hashed: ${hashedPassword.substring(0, 20)}...\n`);
    }

    console.log('✅ All passwords have been hashed successfully!');
    console.log('\n💡 You can now login with your original passwords.');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await pool.end();
    process.exit();
  }
}

// Run the script
hashExistingPasswords();