const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const config = require('./config');
const { errorHandler } = require('./middleware/errors');

function createApp() {
  const app = express();
  app.set('trust proxy', 1); // real client IPs behind a reverse proxy, for rate limiting
  app.use(cors({ origin: config.clientOrigin.split(','), credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/family', require('./routes/family'));
  app.use('/api/tasks', require('./routes/tasks'));
  app.use('/api/responsibilities', require('./routes/responsibilities'));
  app.use('/api/events', require('./routes/events'));
  app.use('/api/billing', require('./routes/billing'));
  app.use('/api/halyk', require('./routes/halykHooks'));
  app.use('/api/reports', require('./routes/reports'));
  app.use('/api/work', require('./routes/work'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/shopping', require('./routes/shopping'));
  app.use('/api', require('./routes/insights'));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
