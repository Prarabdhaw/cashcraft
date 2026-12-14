import { Router } from 'express';
import { z } from 'zod';
import { addDays, today } from '../dates.js';
import { buildSuggestions } from '../ml/suggestions.js';
import { date } from '../validation.js';

export function insightRoutes({ pool, model }) {
  const router = Router();
  router.get('/savings', async (req, res) => {
    const asOf = z.object({ as_of: date.optional() }).parse(req.query).as_of || today();
    const [rows] = await pool.execute(
      `SELECT txn_date AS date, type, amount, category FROM transactions
       WHERE user_id = ? AND txn_date BETWEEN ? AND ?`, [req.user.id, addDays(asOf, -89), asOf]);
    const [[{ first }]] = await pool.execute(
      'SELECT MIN(txn_date) AS first FROM transactions WHERE user_id = ? AND txn_date <= ?', [req.user.id, asOf]);
    const demoMin = Number(process.env.DEMO_MIN_TRANSACTIONS) || 0;
    res.json(buildSuggestions(rows, asOf, model, first, demoMin));
  });
  return router;
}
