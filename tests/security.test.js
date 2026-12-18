import test from 'node:test';
import assert from 'node:assert/strict';
process.env.LOGIN_LIMIT = '3';
process.env.REGISTER_LIMIT = '3';
import request from 'supertest';
const { app } = await import('./helpers.js');

test('every response carries the security headers and hides Express', async () => {
  const res = await request(app).get('/').expect(200);
  assert.match(res.headers['content-security-policy'], /default-src 'self'/);
  assert.match(res.headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['x-frame-options'], 'DENY');
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('the session cookie is HttpOnly and SameSite=Strict', async () => {
  const res = await request(app).post('/api/auth/login').send({ email: 'c1@x.eg', password: 'pw' }).expect(200);
  const cookie = res.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
});

test('errors are generic: malformed and oversized JSON never leak details', async () => {
  const bad = await request(app).post('/api/bookings').set('Content-Type', 'application/json').send('{bad').expect(400);
  assert.deepEqual(bad.body, { error: 'Bad request.' });
  await request(app).post('/api/auth/login').send({ email: 'a@b.eg', password: 'x'.repeat(30000) }).expect(413);
});

test('registration is rate limited', async () => {
  for (let i = 0; i < 3; i += 1)
    await request(app).post('/api/auth/register').send({ full_name: 'N', email: `n${i}@x.eg`, password: 'longenough1' }).expect(201);
  const res = await request(app).post('/api/auth/register').send({ full_name: 'N', email: 'n9@x.eg', password: 'longenough1' }).expect(429);
  assert.ok(Number(res.headers['retry-after']) > 0);
});

test('sign-in is rate limited after repeated failures, even for the right password', async () => {
  for (let i = 0; i < 3; i += 1)
    await request(app).post('/api/auth/login').send({ email: 't@x.eg', password: 'wrong' }).expect(401);
  await request(app).post('/api/auth/login').send({ email: 't@x.eg', password: 'wrong' }).expect(429);
  await request(app).post('/api/auth/login').send({ email: 't@x.eg', password: 'pw' }).expect(429);
});
