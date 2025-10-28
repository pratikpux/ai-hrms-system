require('dotenv').config();
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

async function resetAllPasswords() {
  try {
    const users = [
      { email: 'admin@hrms.com', password: 'Admin@123' },
      { email: 'manager@hrms.com', password: 'Manager@123' },
      { email: 'hr@hrms.com', password: 'Hr@123' },
      { email: 'john.doe@hrms.com', password: 'password123' }
    ];

    console.log('🔄 Resetting all user passwords...\n');

    for (const user of users) {
      const hashedPassword = await bcrypt.hash(user.password, 10);
      
      const result = await pool.query(
        'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING email',
        [hashedPassword, user.email]
      );

      if (result.rows.length > 0) {
        console.log(`✅ ${user.email} → ${user.password}`);
      } else {
        console.log(`⚠️  ${user.email} not found in database`);
      }
    }

    console.log('\n✅ Password reset complete!');
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await pool.end();
  }
}

resetAllPasswords();