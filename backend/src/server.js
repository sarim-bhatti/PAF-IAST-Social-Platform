const app = require('./app');
const { port } = require('./config/env');
const { testConnection } = require('./config/db');

async function start() {
  try {
    await testConnection();
    console.log('MySQL connected successfully.');
    app.listen(port, () => {
      console.log(`PAF-IAST Social Platform API running at http://localhost:${port}`);
    });
  } catch (err) {
    console.error('Could not connect to MySQL:', err.message);
    process.exit(1);
  }
}

start();