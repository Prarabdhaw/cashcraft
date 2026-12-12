import { Router } from 'express';
import { CATEGORIES, PAYMENT_METHODS, RECURRENCE } from '../categories.js';
import { HttpError } from '../middleware/errors.js';
import { id, listQuery, transaction } from '../validation.js';

const COLUMNS = 'id, type, amount, category, payment_method, txn_date AS date, notes, recurrence_hint';

const values = (t) => [t.type, t.amount, t.category, t.payment_method ?? null, t.date, t.notes || null, t.recurrence_hint];

// Every query below is scoped by req.user.id.
export function transactionRoutes({ pool }) {
  const router = Router();

  router.get('/meta', (req, res) => res.json({
    categories: CATEGORIES, payment_methods: PAYMENT_METHODS, recurrence: RECURRENCE,
  }));

  router.get('/', async (req, res) => {
    const q = listQuery.parse(req.query);
    const where = ['user_id = ?'];
    const params = [req.user.id];
    for (const [value, clause] of [[q.from, 'txn_date >= ?'], [q.to, 'txn_date <= ?'],
      [q.type, 'type = ?'], [q.category, 'category = ?']]) {
      if (value) { where.push(clause); params.push(value); }
    }
    const filter = where.join(' AND '); // only fixed clauses; values stay parameterized
    const [[{ total }]] = await pool.execute(`SELECT COUNT(*) AS total FROM transactions WHERE ${filter}`, params);
    // LIMIT/OFFSET use query() because some servers reject them as prepared parameters.
    const [items] = await pool.query(
      `SELECT ${COLUMNS} FROM transactions WHERE ${filter} ORDER BY txn_date DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, q.page_size, (q.page - 1) * q.page_size]);
    res.json({ items, total, page: q.page, page_size: q.page_size });
  });

  const findOne = async (txId, userId) => {
    const [rows] = await pool.execute(`SELECT ${COLUMNS} FROM transactions WHERE id = ? AND user_id = ?`, [txId, userId]);
    if (!rows.length) throw new HttpError(404, 'Transaction not found');
    return rows[0];
  };

  router.post('/', async (req, res) => {
    const t = transaction.parse(req.body);
    const [result] = await pool.execute(
      `INSERT INTO transactions (user_id, type, amount, category, payment_method, txn_date, notes, recurrence_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [req.user.id, ...values(t)]);
    res.status(201).json(await findOne(result.insertId, req.user.id));
  });

  router.put('/:id', async (req, res) => {
    const txId = id.parse(req.params.id);
    const t = transaction.parse(req.body);
    await pool.execute(
      `UPDATE transactions SET type = ?, amount = ?, category = ?, payment_method = ?, txn_date = ?,
       notes = ?, recurrence_hint = ? WHERE id = ? AND user_id = ?`, [...values(t), txId, req.user.id]);
    res.json(await findOne(txId, req.user.id));
  });

  router.delete('/:id', async (req, res) => {
    const [result] = await pool.execute('DELETE FROM transactions WHERE id = ? AND user_id = ?',
      [id.parse(req.params.id), req.user.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Transaction not found');
    res.status(204).end();
  });

  return router;
}
