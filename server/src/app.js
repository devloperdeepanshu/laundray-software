const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const customerRoutes = require('./routes/customers');
const orderRoutes = require('./routes/orders');
const portalRoutes = require('./routes/portal');
const settingsRoutes = require('./routes/settings');
const garmentRoutes = require('./routes/garments');
const agentRoutes = require('./routes/agent');

// Set to false in code to restore live MongoDB reads/writes (no database records are modified).
const DATABASE_HIDE_LOCK = true;

function blockWhenDatabaseDisconnected(req, res, next) {
  if (DATABASE_HIDE_LOCK) {
    return res.status(503).json({
      code: 'DB_DISCONNECTED',
      databaseConnected: false,
      message: 'Database is not connected. No data available.',
    });
  }
  return next();
}

function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
    })
  );

  // Allow localhost web dev, production domains, and Capacitor WebView origins
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, Postman) or Capacitor origins
        if (
          !origin ||
          origin.startsWith('http://localhost') ||
          origin.startsWith('https://localhost') ||
          origin.startsWith('capacitor://') ||
          origin.startsWith('ionic://') ||
          origin === process.env.CLIENT_URL
        ) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      databaseConnected: !DATABASE_HIDE_LOCK,
      service: 'Xpress Laundry & Drycleaners API (Hisar)',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', blockWhenDatabaseDisconnected, authRoutes);
  app.use('/api/dashboard', blockWhenDatabaseDisconnected, dashboardRoutes);
  app.use('/api/customers', blockWhenDatabaseDisconnected, customerRoutes);
  app.use('/api/orders', blockWhenDatabaseDisconnected, orderRoutes);
  app.use('/api/portal', blockWhenDatabaseDisconnected, portalRoutes);
  app.use('/api/settings', blockWhenDatabaseDisconnected, settingsRoutes);
  app.use('/api/garments', blockWhenDatabaseDisconnected, garmentRoutes);
  app.use('/api/agent', blockWhenDatabaseDisconnected, agentRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` });
  });

  // Global error handler
  app.use((err, req, res, next) => {
    console.error('[API Error]', err);
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ message: messages.join(' ') });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid ID format.' });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Duplicate record detected.' });
    }
    res.status(err.statusCode || 500).json({
      message: err.message || 'Internal server error.',
    });
  });

  return app;
}

module.exports = { createApp };
