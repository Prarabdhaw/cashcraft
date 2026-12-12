import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { requireAuth, requireCsrfHeader } from './middleware/auth.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { loadModel } from './ml/model.js';
import { authRoutes } from './routes/auth.js';
import { insightRoutes } from './routes/insights.js';
import { summaryRoutes } from './routes/summary.js';
import { transactionRoutes } from './routes/transactions.js';

export function createApp({ config, pool, verifyGoogleToken, model = loadModel() }) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '20kb' }));
  app.use(cookieParser());

  // No database query here, so uptime checks do not consume database quota.
  app.get('/api/health', (req, res) => res.json({ status: 'ok', model: model ? model.trainedAt : null }));
  app.get('/api/health/db', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (err) {
      console.error(err);
      res.status(503).json({ status: 'database unavailable' });
    }
  });

  app.use('/api', requireCsrfHeader, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api/auth', authRoutes({ config, pool, verifyGoogleToken }));
  const auth = requireAuth(config, pool);
  app.use('/api/transactions', auth, transactionRoutes({ pool }));
  app.use('/api/summary', auth, summaryRoutes({ pool }));
  app.use('/api/insights', auth, insightRoutes({ pool, model }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
