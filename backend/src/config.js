require('dotenv').config();
const crypto = require('crypto');

const port = Number(process.env.PORT) || 5000;
const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-me';
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// ---- Halyk ePay ---------------------------------------------------------------------
// mock = built-in Halyk simulator (no credentials, works offline)
// test = Halyk ePay test environment (test credentials, no real money)
// prod = real payments
const halykEnv = ['mock', 'test', 'prod'].includes(process.env.HALYK_ENV) ? process.env.HALYK_ENV : 'mock';
const mockPort = Number(process.env.HALYK_MOCK_PORT) || 4100;
const mockBase = `http://localhost:${mockPort}`;
const HALYK_URLS = {
  mock: {
    oauthUrl: `${mockBase}/oauth2/token`,
    apiUrl: `${mockBase}/api`,
    widgetUrl: `${mockBase}/payform/payment-api.js`,
  },
  test: {
    oauthUrl: 'https://test-epay-oauth.epayment.kz/oauth2/token',
    // (testepay.homebank.kz/api no longer answers; this is the current test status API)
    apiUrl: 'https://test-epay-api.epayment.kz',
    widgetUrl: 'https://test-epay.epayment.kz/payform/payment-api.js',
  },
  prod: {
    oauthUrl: 'https://epay-oauth.homebank.kz/oauth2/token',
    apiUrl: 'https://epay-api.homebank.kz',
    widgetUrl: 'https://epay.homebank.kz/payform/payment-api.js',
  },
};

const config = {
  port,
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/homesync',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin,
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  // Shared secret for retraining the ML model with people's labels (must match ML_TOKEN of the ML service)
  mlToken: process.env.ML_TOKEN || 'homesync-dev-ml-token',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  // HomeSync AI agents (multi-agent assistant). AI_AGENTS=0 switches back to a single model call.
  agentsEnabled: process.env.AI_AGENTS !== '0',
  agentsTimeoutMs: Number(process.env.AI_AGENTS_TIMEOUT_MS) || 90000,

  // Where people use the app (Halyk sends them back here) and where Halyk can reach this API.
  appUrl: (process.env.APP_URL || clientOrigin.split(',')[0]).replace(/\/$/, ''),
  publicApiUrl: (process.env.PUBLIC_API_URL || `http://localhost:${port}`).replace(/\/$/, ''),

  // Pricing from the presentation: Premium is a paid subscription for the whole family.
  premium: {
    priceKzt: Number(process.env.PREMIUM_PRICE_KZT) || 2990,
    periodDays: Number(process.env.PREMIUM_DAYS) || 30,
  },

  halyk: {
    env: halykEnv,
    mockPort,
    clientId: process.env.HALYK_CLIENT_ID || 'test',
    clientSecret: process.env.HALYK_CLIENT_SECRET || (halykEnv === 'mock' ? 'mock-secret' : ''),
    terminal: process.env.HALYK_TERMINAL || (halykEnv === 'mock' ? 'mock-terminal' : ''),
    // Shared secret in the postLink URL, so only Halyk (who got the URL from us) can ping it.
    // If it isn't set, derive a stable one from JWT_SECRET.
    postlinkSecret:
      process.env.HALYK_POSTLINK_SECRET ||
      crypto.createHmac('sha256', jwtSecret).update('halyk-postlink').digest('hex').slice(0, 32),
    ...HALYK_URLS[halykEnv],
  },
};

if (process.env.NODE_ENV === 'production' && config.jwtSecret === 'dev-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = config;
