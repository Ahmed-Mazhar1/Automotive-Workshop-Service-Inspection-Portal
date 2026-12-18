import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, db, bookingFor, signIn, OIL } from './helpers.js';

const make = async (agent, change) => (await agent.post('/api/bookings').send(bookingFor(change)).expect(201)).body;

test('without a session, booking routes answer 401', async () => {
  await request(app).get('/api/bookings').expect(401);
  await request(app).post('/api/bookings').send(bookingFor()).expect(401);
  await request(app).patch('/api/bookings/1/status').send({ status: 'In Progress' }).expect(401);
  await request(app).post('/api/bookings/1/estimate-items').send({ description: 'x', amount_egp: 1 }).expect(401);
});

test('a customer only sees and reaches their own bookings', async () => {
  const one = await signIn('c1@x.eg');
  const two = await signIn('c2@x.eg');
  const mine = await make(one, { slot_date: '2099-02-07' });
  assert.deepEqual((await two.get('/api/bookings').expect(200)).body.map((b) => b.id).includes(mine.id), false);
  await two.get(`/api/bookings/${mine.id}`).expect(404);
  await two.delete(`/api/bookings/${mine.id}`).expect(404);
  await one.get(`/api/bookings/${mine.id}`).expect(200);
});

test('a technician sees every booking but cannot create or delete one', async () => {
  const one = await signIn('c1@x.eg');
  const tech = await signIn('t@x.eg');
  const mine = await make(one, { slot_date: '2099-02-08' });
  const ids = (await tech.get('/api/bookings').expect(200)).body.map((b) => b.id);
  assert.ok(ids.includes(mine.id));
  await tech.post('/api/bookings').send(bookingFor()).expect(403);
  await tech.delete(`/api/bookings/${mine.id}`).expect(403);
});

test('a customer can cancel their own booking before work starts, not after', async () => {
  const one = await signIn('c1@x.eg');
  const tech = await signIn('t@x.eg');
  const first = await make(one, { slot_date: '2099-02-09' });
  await one.delete(`/api/bookings/${first.id}`).expect(204);
  await one.get(`/api/bookings/${first.id}`).expect(404);
  const second = await make(one, { slot_date: '2099-02-10' });
  await tech.patch(`/api/bookings/${second.id}/status`).send({ status: 'In Progress' }).expect(200);
  await one.delete(`/api/bookings/${second.id}`).expect(409);
});

test('status can only move forward one step at a time', async () => {
  const one = await signIn('c1@x.eg');
  const tech = await signIn('t@x.eg');
  const b = await make(one, { slot_date: '2099-02-11' });
  const status = (s) => tech.patch(`/api/bookings/${b.id}/status`).send({ status: s });
  await status('Completed').expect(409);   // skipping a step
  await status('Booked').expect(409);      // staying put
  await status('Nonsense').expect(409);
  await status('In Progress').expect(200);
  await status('Booked').expect(409);      // going back
});

test('cost lines: validation, running total, and none after completion', async () => {
  const one = await signIn('c1@x.eg');
  const tech = await signIn('t@x.eg');
  const b = await make(one, { slot_date: '2099-02-12' });
  const add = (body) => tech.post(`/api/bookings/${b.id}/estimate-items`).send(body);
  for (const bad of [{ description: '', amount_egp: 10 }, { description: 'x', amount_egp: 0 }, { description: 'x', amount_egp: -5 },
    { description: 'x', amount_egp: '100' }, { description: 'x'.repeat(201), amount_egp: 10 }, {}])
    await add(bad).expect(422);
  await add({ description: 'Pads', amount_egp: 800 }).expect(201);
  const res = await add({ description: 'Labour', amount_egp: 250.5 }).expect(201);
  assert.equal(res.body.estimate_total, 1050.5);
  await tech.patch(`/api/bookings/${b.id}/status`).send({ status: 'In Progress' }).expect(200);
  await tech.patch(`/api/bookings/${b.id}/status`).send({ status: 'Completed' }).expect(200);
  await add({ description: 'Late', amount_egp: 5 }).expect(409);
  const seen = await one.get(`/api/bookings/${b.id}`).expect(200); // the customer sees the result
  assert.equal(seen.body.status, 'Completed');
  assert.equal(seen.body.estimate_total, 1050.5);
});

test('inspection notes: only text up to 2000 characters, saved and returned', async () => {
  const one = await signIn('c1@x.eg');
  const tech = await signIn('t@x.eg');
  const b = await make(one, { slot_date: '2099-02-16' });
  const notes = (v) => tech.patch(`/api/bookings/${b.id}/notes`).send({ inspection_notes: v });
  await notes(42).expect(422);
  await notes('x'.repeat(2001)).expect(422);
  const res = await notes('تم فحص الفرامل').expect(200);
  assert.equal(res.body.inspection_notes, 'تم فحص الفرامل');
  await one.patch(`/api/bookings/${b.id}/notes`).send({ inspection_notes: 'hack' }).expect(403);
});

test('oil change booking needs mileage; other services do not', async () => {
  const one = await signIn('c1@x.eg');
  await one.post('/api/bookings').send(bookingFor({ service_id: OIL, slot_date: '2099-02-14' })).expect(422);
  const ok = await one.post('/api/bookings').send(bookingFor({ service_id: OIL, slot_date: '2099-02-14', mileage_km: 45000, last_oil_change_date: '2025-06-01' })).expect(201);
  assert.equal(ok.body.mileage_km, 45000);
  await make(one, { slot_date: '2099-02-14' }); // brake check without mileage
});

test('hostile text is stored as plain text and the tables stay intact', async () => {
  const one = await signIn('c1@x.eg');
  const users = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const evil = "'); DROP TABLE users;-- <script>alert(1)</script>";
  const b = await make(one, { slot_date: '2099-02-15', car_model: evil.slice(0, 50), issue_description: evil });
  const back = await one.get(`/api/bookings/${b.id}`).expect(200);
  assert.equal(back.body.issue_description, evil); // returned as data; the page escapes it when drawing
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, users);
});

test('a booking for a service that does not exist is rejected', async () => {
  const one = await signIn('c1@x.eg');
  const res = await one.post('/api/bookings').send(bookingFor({ service_id: 999 })).expect(422);
  assert.ok(res.body.fields.service_id);
});
