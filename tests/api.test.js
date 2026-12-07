import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.DB_PATH = ':memory:';
await import('../db/database.js').then(({ initDb }) => initDb());
const { getDb } = await import('../db/database.js');
const { hashPassword } = await import('../middleware/auth.js');
const { app } = await import('../server.js');

const addUser = getDb().prepare('INSERT INTO users (full_name,email,password,role) VALUES (?,?,?,?)');
addUser.run('C', 'c@x.eg', hashPassword('pw'), 'customer');
addUser.run('T', 't@x.eg', hashPassword('pw'), 'technician');
getDb().prepare("INSERT INTO services (name,category,tier,price_egp) VALUES ('Brake Check','Brakes','Basic',500)").run();

const booking = {
  service_id: 1, slot_date: '2099-01-03', slot_time: '09:00', car_brand: 'Kia', car_model: 'Rio',
  car_year: 2020, issue_description: 'صوت في الفرامل', contact_mobile: '01012345678', contact_email: 'c@x.eg',
};

test('booking, validation, access and completion rules', async () => {
  const customer = request.agent(app);
  const tech = request.agent(app);
  await request(app).get('/api/bookings').expect(401);
  await customer.post('/api/auth/login').send({ email: 'c@x.eg', password: 'pw' }).expect(200);
  await tech.post('/api/auth/login').send({ email: 't@x.eg', password: 'pw' }).expect(200);
  const bad = await customer.post('/api/bookings').send({ ...booking, car_year: 1900 }).expect(422);
  assert.ok(bad.body.fields.car_year);
  await customer.post('/api/bookings').send(booking).expect(201);
  await customer.patch('/api/bookings/1/status').send({ status: 'In Progress' }).expect(403);
  await tech.patch('/api/bookings/1/status').send({ status: 'In Progress' }).expect(200);
  await tech.patch('/api/bookings/1/status').send({ status: 'Completed' }).expect(409);
  await tech.post('/api/bookings/1/estimate-items').send({ description: 'Pads', amount_egp: 800 }).expect(201);
  await tech.patch('/api/bookings/1/status').send({ status: 'Completed' }).expect(200);
  await customer.delete('/api/bookings/1').expect(409);
  await customer.post('/api/bookings').send(booking).expect(201);
  await customer.post('/api/bookings').send(booking).expect(409);
});
