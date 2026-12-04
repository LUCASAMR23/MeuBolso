const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { once } = require('node:events');
const express = require('express');
const { Pool } = require('pg');
const { database } = require('../dist/database.js');
const router = require('../dist/routes/finance.js').default;

test('PostgreSQL enforces category ownership/type and returns calendar dates', {
  skip: !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to run against PostgreSQL',
}, async t => {
  const connectionString = process.env.TEST_DATABASE_URL;
  const schema = 'meubolso_test_' + randomUUID().replaceAll('-', '');
  const admin = new Pool({ connectionString });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const pool = new Pool({ connectionString, options: `-c search_path=${schema},public` });
  t.after(async () => {
    await pool.end();
    try { await admin.query(`DROP SCHEMA ${schema} CASCADE`); }
    finally { await admin.end(); }
  });
  const sql = (await readFile(resolve(__dirname, '../../database/schema.sql'), 'utf8'))
    .replace('CREATE EXTENSION IF NOT EXISTS "pgcrypto";', '');
  await pool.query(sql);
  const users = await pool.query("INSERT INTO users (name,email,password_hash) VALUES ('A','a@test.invalid','test'),('B','b@test.invalid','test') RETURNING id");
  const owner = users.rows[0].id;
  const other = users.rows[1].id;
  t.mock.method(database, 'query', pool.query.bind(pool));
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.userId = owner; next(); });
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const request = async (path, body) => {
    const result = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: result.status, body: await result.json() };
  };
  const ownCategory = (await request('/categories', { name: 'Alimentação', type: 'expense' })).body.id;
  assert.ok(ownCategory);
  const income = (await request('/categories', { name: 'Salário', type: 'income' })).body.id;
  const foreign = (await pool.query("INSERT INTO categories(user_id,name,type) VALUES ($1,'Privada','expense') RETURNING id", [other])).rows[0].id;
  const transaction = { description: 'Almoço', amount: '12.50', type: 'expense', occurredAt: '2026-12-04' };
  for (const id of [foreign, income, randomUUID()]) {
    assert.equal((await request('/transactions', { ...transaction, categoryId: id })).status, 400);
  }
  assert.equal((await pool.query('SELECT * FROM transactions')).rowCount, 0);
  assert.equal((await request('/transactions', { ...transaction, categoryId: ownCategory })).status, 201);
  assert.equal((await request('/transactions', { ...transaction, description: 'Sem categoria' })).status, 201);
  assert.equal((await request('/categories', { name: 'Alimentação', type: 'expense' })).status, 409);
  assert.equal((await request('/goals', { name: 'Reserva', targetAmount: '100.00', deadline: '2027-01-31' })).status, 201);
  const dashboard = await request('/dashboard?month=2026-12');
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.summary.expense, 25);
  assert.equal(dashboard.body.transactions[0].occurred_at, '2026-12-04');
  assert.equal(dashboard.body.goals[0].deadline, '2027-01-31');
  assert.equal((await request('/dashboard?month=2027-01')).body.summary.expense, 0);
});
