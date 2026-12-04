const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { database } = require('../dist/database.js');
const router = require('../dist/routes/finance.js').default;
const { dateOnly, monthBounds, money } = require('../dist/validation.js');

async function setup(t, query = () => { throw new Error('Unexpected database access'); }) {
  t.mock.method(database, 'query', query);
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.userId = '11111111-1111-4111-8111-111111111111'; next(); });
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return async (path, body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test('calendar validation rejects rollovers and month boundaries do not depend on timezone', () => {
  assert.equal(dateOnly('2024-02-29'), '2024-02-29');
  for (const date of ['2026-02-29', '2026-04-31', '0000-01-01', '2026-13-01', '2026-01-00', [], 2026]) assert.throws(() => dateOnly(date));
  assert.deepEqual(monthBounds('2026-12'), ['2026-12-01', '2027-01-01']);
  assert.deepEqual(monthBounds('2024-02'), ['2024-02-01', '2024-03-01']);
  for (const month of ['2026-00', '2026-13', 'bad', '', ['2026-01'], '0000-01']) assert.throws(() => monthBounds(month));
});

test('amounts respect positive NUMERIC(12,2) values without implicit coercion', () => {
  for (const value of [0.01, '9999999999.99', '12.50', 10]) assert.equal(money(value), String(value));
  for (const value of [-1, 0, Infinity, NaN, true, [], {}, '', ' ', '1e2', '0x10', 0.001, 10000000000]) assert.throws(() => money(value));
});

test('invalid finance payloads return 400 before querying the database', async t => {
  const request = await setup(t);
  const valid = { description: 'Almoço', amount: 12.5, type: 'expense', occurredAt: '2026-12-04' };
  for (const change of [{ description: ' ' }, { description: 1 }, { amount: -5 }, { amount: true }, { amount: 1.234 }, { type: 'other' }, { occurredAt: '2026-02-30' }, { categoryId: 'invalid' }]) {
    assert.equal((await request('/transactions', { ...valid, ...change })).status, 400);
  }
  assert.equal((await request('/transactions', [])).status, 400);
  assert.equal((await request('/categories', { name: ' ', type: 'expense' })).status, 400);
  assert.equal((await request('/categories', { name: 'Casa', type: 'expense', color: 'red' })).status, 400);
  assert.equal((await request('/goals', { name: 'Meta', targetAmount: -100 })).status, 400);
  assert.equal((await request('/goals', { name: 'Meta', targetAmount: 100, deadline: '2026-02-29' })).status, 400);
  for (const month of ['2026-13', 'invalid', '']) assert.equal((await request(`/dashboard?month=${month}`)).status, 400);
  assert.equal((await request('/dashboard?month=2026-01&month=2026-02')).status, 400);
});

test('a category rejected by the database returns a recoverable client error', async t => {
  const request = await setup(t, async () => ({ rows: [] }));
  const result = await request('/transactions', { description: 'Almoço', amount: 12.5, type: 'expense', occurredAt: '2026-12-04', categoryId: '22222222-2222-4222-8222-222222222222' });
  assert.equal(result.status, 400);
  assert.match(result.body.message, /categoria sua/);
});

test('valid optional fields and trimmed descriptions reach the database', async t => {
  const calls = [];
  const request = await setup(t, async (_sql, values) => { calls.push(values); return { rows: [{ id: 'saved' }] }; });
  assert.equal((await request('/transactions', { description: '  Almoço  ', amount: '12.50', type: 'expense', occurredAt: '2026-12-04', categoryId: '' })).status, 201);
  assert.deepEqual(calls[0].slice(1), [null, 'Almoço', '12.50', 'expense', '2026-12-04']);
  assert.equal((await request('/goals', { name: '  Reserva  ', targetAmount: 100, deadline: '' })).status, 201);
  assert.deepEqual(calls[1].slice(1), ['Reserva', '100', null]);
});

test('duplicate category is reported as a conflict', async t => {
  const request = await setup(t, async () => { throw Object.assign(new Error('duplicate'), { code: '23505' }); });
  assert.equal((await request('/categories', { name: 'Casa', type: 'expense' })).status, 409);
});
