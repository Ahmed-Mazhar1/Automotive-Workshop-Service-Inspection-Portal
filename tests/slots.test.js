import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, bookingFor, signIn, BRAKES, OIL, SATURDAY, FRIDAY } from './helpers.js';

const slots = (serviceId, date) => request(app).get(`/api/slots?serviceId=${serviceId}&date=${date}`);

test('an empty day offers four slots with capacity 2', async () => {
  const res = await slots(BRAKES, '2099-01-04').expect(200);
  assert.deepEqual(res.body.map((s) => s.time), ['09:00', '11:00', '13:00', '15:00']);
  assert.ok(res.body.every((s) => s.remaining === 2));
});

test('capacity: each booking lowers availability and a full slot disappears', async () => {
  const one = await signIn('c1@x.eg');
  const two = await signIn('c2@x.eg');
  await one.post('/api/bookings').send(bookingFor()).expect(201);
  assert.equal((await slots(BRAKES, SATURDAY)).body.find((s) => s.time === '09:00').remaining, 1);
  await two.post('/api/bookings').send(bookingFor()).expect(201);
  assert.ok(!(await slots(BRAKES, SATURDAY)).body.some((s) => s.time === '09:00'));
  await one.post('/api/bookings').send(bookingFor()).expect(409); // full
});

test('capacity is counted per service', async () => {
  const res = await slots(OIL, SATURDAY).expect(200);
  assert.equal(res.body.find((s) => s.time === '09:00').remaining, 2);
});

test('cancelling a booking frees its slot', async () => {
  const agent = await signIn('c1@x.eg');
  const made = await agent.post('/api/bookings').send(bookingFor({ slot_time: '11:00' })).expect(201);
  assert.equal((await slots(BRAKES, SATURDAY)).body.find((s) => s.time === '11:00').remaining, 1);
  await agent.delete(`/api/bookings/${made.body.id}`).expect(204);
  assert.equal((await slots(BRAKES, SATURDAY)).body.find((s) => s.time === '11:00').remaining, 2);
});

test('Friday is closed and past dates have no slots', async () => {
  assert.deepEqual((await slots(BRAKES, FRIDAY).expect(200)).body, []);
  assert.deepEqual((await slots(BRAKES, '2020-01-04').expect(200)).body, []);
});

test('bad requests: invalid or missing date, unknown service', async () => {
  await slots(BRAKES, '2099-13-45').expect(400);
  await request(app).get(`/api/slots?serviceId=${BRAKES}`).expect(400);
  await slots(999, SATURDAY).expect(404);
});
