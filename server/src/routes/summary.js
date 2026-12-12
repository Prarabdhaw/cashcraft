import { Router } from 'express';
import { z } from 'zod';
import { today } from '../dates.js';
import { seriesRange, summarise } from '../summary.js';
import { date } from '../validation.js';

export function summaryRoutes({ pool }) {
  const router = Router();
  router.get('/', async (req, res) => {
    const q = z.object({ period: z.enum(['daily', 'weekly', 'monthly']).default('monthly'), date: date.optional() })
      .parse(req.query);
    const asOf = q.date || today();
    const { from, to } = seriesRange(q.period, asOf);
    const [rows] = await pool.execute(
      `SELECT txn_date AS date, type, category, SUM(amount) AS total FROM transactions
       WHERE user_id = ? AND txn_date BETWEEN ? AND ? GROUP BY txn_date, type, category`,
      [req.user.id, from, to]);
    res.json(summarise(rows, q.period, asOf));
  });
  return router;
}
