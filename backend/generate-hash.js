const bcrypt = require('bcryptjs');

async function generateHash() {
  const password = 'password123';
  const hash = await bcrypt.hash(password, 10);
  
  console.log('=================================');
  console.log('Password:', password);
  console.log('Generated Hash:', hash);
  console.log('=================================');
  console.log('\nSQL Command to update database:');
  console.log(`UPDATE users SET password_hash = '${hash}';`);
  console.log('=================================');
}

generateHash();