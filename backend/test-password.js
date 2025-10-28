const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'hrms_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD,
});

async function testPassword() {
  try {
    const result = await pool.query(
      "SELECT email, password_hash FROM users WHERE email = 'john.doe@hrms.com'"
    );
    
    if (result.rows.length === 0) {
      console.log('❌ User not found!');
      return;
    }
    
    const user = result.rows[0];
    console.log('Email:', user.email);
    console.log('Hash in DB:', user.password_hash.substring(0, 30) + '...');
    
    const testPassword = 'password123';
    const isValid = await bcrypt.compare(testPassword, user.password_hash);
    
    console.log('\nTesting password:', testPassword);
    console.log('Result:', isValid ? '✅ VALID' : '❌ INVALID');
    
    if (!isValid) {
      console.log('\n🔧 Generating correct hash...');
      const correctHash = await bcrypt.hash(testPassword, 10);
      console.log('Use this hash:');
      console.log(correctHash);
      console.log('\nSQL to fix:');
      console.log(`UPDATE users SET password_hash = '${correctHash}';`);
    }
    
    pool.end();
  } catch (error) {
    console.error('Error:', error.message);
    pool.end();
  }
}
