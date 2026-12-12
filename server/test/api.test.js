// Needs a real, disposable database:  TEST_DB_NAME=finance_test npm test
// Uses the same DB_HOST/DB_USER/... variables. It DELETES all rows in that database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { dbConfig } from '../src/config.js';
import { createPool } from '../src/db.js';

const skip = !process.env.TEST_DB_NAME && 'set TEST_DB_NAME to run API tests';
let pool, app;
const config = { production: false, jwtSecret: 'test-secret', clientOrigins: ['http://localhost:5173'] };
const verifyGoogleToken = async (token) => {
  if (!token.startsWith('ok-')) throw new Error('bad token');
  return { sub: token, email: `${token}@example.com`, email_verified: true, name: token };
};

before(async () => {
  if (skip) return;
  const env = { ...process.env, DB_NAME: process.env.TEST_DB_NAME };
  execFileSync(process.execPath, ['scripts/migrate.js'], { env });
  pool = createPool(dbConfig(env));
  await pool.query('DELETE FROM users');
  app = createApp({ config, pool, verifyGoogleToken });
});
after(async () => pool?.end());

const H = ['X-Requested-With', 'fetch'];
const signIn = async (name) => {
  const agent = request.agent(app);
  await agent.post('/api/auth/google').set(...H).send({ credential: name }).expect(200);
  return agent;
};
const tx = { type: 'expense', amount: 250.5, category: 'dining', date: '2026-03-10', notes: "Robert'); DROP TABLE users;--" };

test('auth, CSRF header and health', { skip }, async () => {
  await request(app).get('/api/health').expect(200);
  await request(app).get('/api/health/db').expect(200);
  for (const path of ['/api/transactions', '/api/summary', '/api/insights/savings', '/api/auth/me']) {
    await request(app).get(path).expect(401);
  }
  await request(app).post('/api/auth/google').set(...H).send({ credential: 'forged' }).expect(401);
  await request(app).post('/api/auth/google').send({ credential: 'ok-x' }).expect(403);
  const a = await signIn('ok-me');
  const me = await a.get('/api/auth/me').expect(200);
  assert.equal(me.body.user.email, 'ok-me@example.com');
  await a.post('/api/auth/logout').set(...H).expect(204);
  await a.get('/api/auth/me').expect(401);
});

test('CRUD, validation, filters and isolation between users', { skip }, async () => {
  const alice = await signIn('ok-alice');
  const bob = await signIn('ok-bob');
  const created = (await alice.post('/api/transactions').set(...H).send(tx).expect(201)).body;
  assert.equal(created.amount, 250.5);
  assert.equal(created.date, '2026-03-10');
  assert.equal(created.notes, tx.notes);

  for (const bad of [{ amount: -1 }, { amount: 1.234 }, { date: '2026-02-30' }, { category: 'salary' }, { user_id: 1 }]) {
    await alice.post('/api/transactions').set(...H).send({ ...tx, ...bad }).expect(400);
  }

  assert.equal((await bob.get('/api/transactions').expect(200)).body.total, 0);
  await bob.put(`/api/transactions/${created.id}`).set(...H).send({ ...tx, amount: 1 }).expect(404);
  await bob.delete(`/api/transactions/${created.id}`).set(...H).expect(404);
  assert.equal((await bob.get('/api/summary?date=2026-03-10')).body.current.expense, 0);

  await alice.put(`/api/transactions/${created.id}`).set(...H).send({ ...tx, amount: 300 }).expect(200);
  await alice.post('/api/transactions').set(...H)
    .send({ type: 'income', amount: 1000, category: 'salary', date: '2026-03-01' }).expect(201);
  const filtered = await alice.get('/api/transactions?type=expense&category=dining&from=2026-03-01&to=2026-03-31').expect(200);
  assert.equal(filtered.body.total, 1);
  assert.equal(filtered.body.items[0].amount, 300);

  const month = (await alice.get('/api/summary?period=monthly&date=2026-03-15').expect(200)).body;
  assert.deepEqual([month.current.income, month.current.expense, month.current.net, month.current.savings_rate], [1000, 300, 700, 0.7]);
  assert.deepEqual(month.categories, [{ category: 'dining', amount: 300 }]);
  for (const period of ['daily', 'weekly']) {
    assert.equal((await alice.get(`/api/summary?period=${period}&date=2026-03-10`)).body.current.expense, 300);
  }
  const insights = (await alice.get('/api/insights/savings?as_of=2026-03-15').expect(200)).body;
  assert.equal(insights.mode, 'baseline');
  assert.equal(insights.suggestions[0].category, 'dining');

  await alice.delete(`/api/transactions/${created.id}`).set(...H).expect(204);
});
