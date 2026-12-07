import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { validateBooking } from '../middleware/validators.js';

process.env.DB_PATH = ':memory:';
const { app } = await import('../server.js');
const { getDb } = await import('../db/database.js');
getDb().prepare("INSERT INTO services (name,category,tier,price_egp) VALUES ('Oil Change','Maintenance','Basic',900), ('Brake Check','Brakes','Standard',500)").run();

const oil = { id: 1, name: 'Oil Change' };
const valid = {
  slot_date: '2099-01-03', slot_time: '09:00', car_brand: 'Kia', car_model: 'Rio', car_year: 2020,
  issue_description: 'Service due', contact_mobile: '01012345678', contact_email: 'a@b.eg', mileage_km: 50000,
};
const errorsFor = (change, service = oil) => validateBooking({ ...valid, ...change }, service).errors;

test('J1: the server filters services', async () => {
  const res = await request(app).get('/api/services?category=Brakes&tier=Standard').expect(200);
  assert.deepEqual(res.body.map((s) => s.name), ['Brake Check']);
});

test('valid booking has no errors', () => assert.deepEqual(errorsFor({}), {}));

test('invalid inputs are rejected', () => {
  assert.ok(errorsFor({ car_brand: 'Tank' }).car_brand);
  assert.ok(errorsFor({ contact_mobile: '01312345678' }).contact_mobile);
  assert.ok(errorsFor({ slot_date: '2099-01-02' }).slot_date); // a Friday
  assert.ok(errorsFor({ issue_description: '  ' }).issue_description);
});

test('business rule: mileage is required only for oil changes', () => {
  assert.ok(errorsFor({ mileage_km: null }).mileage_km);
  assert.deepEqual(errorsFor({ mileage_km: null }, { id: 2, name: 'Brake Check' }), {});
  assert.ok(errorsFor({ last_oil_change_date: '2999-01-01' }).last_oil_change_date);
});

test('security: wrong or missing sign-in is refused', async () => {
  await request(app).post('/api/auth/login').send({ email: "' OR 1=1 --", password: 'x' }).expect(401);
  await request(app).post('/api/bookings').send(valid).expect(401);
});
