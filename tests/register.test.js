import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { validateRegistration } from '../middleware/validators.js';

process.env.DB_PATH = ':memory:';
const { app } = await import('../server.js');
const { getDb } = await import('../db/database.js');
const valid = { full_name: 'Mona Ali', email: 'Mona@Example.com', password: 'longenough1' };

test('positive: a new customer can register and is signed in', async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(valid).expect(201);
  assert.equal(res.body.user.role, 'customer');
  assert.equal(res.body.user.email, 'mona@example.com'); // stored lower-case
  await agent.get('/api/auth/me').expect(200);
  await agent.post('/api/auth/logout').expect(204);
  await agent.post('/api/auth/login').send({ email: 'mona@example.com', password: valid.password }).expect(200);
});

test('negative: invalid input is rejected and nothing is saved', async () => {
  const before = getDb().prepare('SELECT COUNT(*) AS n FROM users').get().n;
  for (const [change, field] of [[{ full_name: '  ' }, 'full_name'], [{ email: 'not-an-email' }, 'email'], [{ password: 'short' }, 'password'], [{ password: 12345678 }, 'password']]) {
    const res = await request(app).post('/api/auth/register').send({ ...valid, email: 'x@y.eg', ...change }).expect(422);
    assert.ok(res.body.fields[field], field);
  }
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM users').get().n, before);
});

test('business rule: an email can only be registered once, in any letter case', async () => {
  await request(app).post('/api/auth/register').send(valid).expect(409);
  await request(app).post('/api/auth/register').send({ ...valid, email: 'MONA@EXAMPLE.COM' }).expect(409);
});

test('security: the role cannot be chosen by the client', async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register')
    .send({ full_name: 'Sneaky', email: 'sneaky@example.com', password: 'longenough1', role: 'technician' }).expect(201);
  assert.equal(res.body.user.role, 'customer');
  assert.equal(getDb().prepare('SELECT role FROM users WHERE email = ?').get('sneaky@example.com').role, 'customer');
  getDb().prepare("INSERT INTO services (name,category,tier,price_egp) VALUES ('Brake Check','Brakes','Basic',500)").run();
  const booking = await agent.post('/api/bookings').send({
    service_id: 1, slot_date: '2099-01-03', slot_time: '09:00', car_brand: 'Kia', car_model: 'Rio', car_year: 2020,
    issue_description: 'Noise', contact_mobile: '01012345678', contact_email: 'sneaky@example.com',
  }).expect(201);
  await agent.patch(`/api/bookings/${booking.body.id}/status`).send({ status: 'In Progress' }).expect(403);
});

test('security: the password is stored as a salted hash and never returned', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ full_name: 'Hash Check', email: 'hash@example.com', password: 'plain-text-pw-1' }).expect(201);
  assert.ok(!JSON.stringify(res.body).includes('plain-text-pw-1'));
  const stored = getDb().prepare('SELECT password FROM users WHERE email = ?').get('hash@example.com').password;
  assert.ok(!stored.includes('plain-text-pw-1') && stored.includes(':'));
});

test('validateRegistration trims the name and lower-cases the email', () => {
  const { errors, data } = validateRegistration({ ...valid, full_name: '  Mona  ' });
  assert.deepEqual(errors, {});
  assert.equal(data.full_name, 'Mona');
  assert.equal(data.email, 'mona@example.com');
});
