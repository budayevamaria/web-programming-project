const mongoose = require('mongoose');
const config = require('./config');
const { createApp } = require('./app');

async function main() {
  if (config.halyk.env === 'mock') {
    // Built-in Halyk ePay simulator: lets the whole payment flow run locally without credentials
    const { startFakeHalyk } = require('./mock/fakeHalyk');
    await startFakeHalyk(config.halyk.mockPort);
  }
  await mongoose.connect(config.mongoUri);
  console.log('MongoDB connected');
  const app = createApp();
  // The ML service starts from its seed data: send it the answers people gave (in the background)
  require('./services/workDetector').syncOnStart().catch((err) => console.warn('[work detector] sync failed:', err.message));
  app.listen(config.port, () => console.log(`HomeSync API on http://localhost:${config.port} · payments: Halyk ePay (${config.halyk.env})`));
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
