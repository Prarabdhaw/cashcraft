// Load ~5 months of demo data into an account that has already signed in once.
//   npm run seed -- you@gmail.com
// Rows are tagged "[demo]"; remove them with: npm run seed -- you@gmail.com --remove
import { dbConfig } from '../src/config.js';
import { addDays, today } from '../src/dates.js';
import { createPool } from '../src/db.js';

const [email, flag] = process.argv.slice(2);
if (!email) throw new Error('Usage: npm run seed -- you@gmail.com [--remove]');
const pool = createPool(dbConfig());
try {
  const [[user]] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
  if (!user) throw new Error(`No user ${email}. Sign in to the app once first.`);
  await pool.execute("DELETE FROM transactions WHERE user_id = ? AND notes = '[demo]'", [user.id]);
  if (flag !== '--remove') {
    let s = 7; // fixed seed so the demo is repeatable
    const random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const rows = [];
    const add = (type, amount, category, date) => rows.push(
      [user.id, type, Math.round(amount), category, 'card', date, '[demo]', 'one-time']);
    for (let age = 149; age >= 0; age--) {
      const date = addDays(today(), -age);
      const splurge = age < 45 ? 2 : 1;
      if (age % 30 === 10) {
        add('income', 60000, 'salary', date);
        add('expense', 15000, 'rent', date);
        add('expense', 2800, 'utilities', date);
        add('expense', 1200, 'subscriptions', date);
      }
      if (random() < 0.45) add('expense', 500 + random() * 900, 'groceries', date);
      if (random() < 0.7) add('expense', 80 + random() * 200, 'transport', date);
      for (let i = 0; i < splurge; i++) if (random() < 0.45) add('expense', 200 + random() * 700, 'dining', date);
      if (random() < 0.08 * splurge) add('expense', 1000 + random() * 3000, 'shopping', date);
      if (random() < 0.1) add('expense', 300 + random() * 900, 'entertainment', date);
    }
    await pool.query(`INSERT INTO transactions
      (user_id, type, amount, category, payment_method, txn_date, notes, recurrence_hint) VALUES ?`, [rows]);
    console.log(`Inserted ${rows.length} demo transactions`);
  } else console.log('Demo transactions removed');
} finally {
  await pool.end();
}
