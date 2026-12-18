// Shared set-up for the API tests: an in-memory database with two customers,
// one technician and two services. Import this before anything else.
process.env.DB_PATH = ':memory:';
const { app } = await import('../server.js');
const { getDb } = await import('../db/database.js');
const { hashPassword } = await import('../middleware/auth.js');
import request from 'supertest';

export { app };
export const db = getDb();

const addUser = db.prepare('INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, ?)');
addUser.run('Customer One', 'c1@x.eg', hashPassword('pw'), 'customer');
addUser.run('Customer Two', 'c2@x.eg', hashPassword('pw'), 'customer');
addUser.run('Technician', 't@x.eg', hashPassword('pw'), 'technician');
db.prepare("INSERT INTO services (name, category, tier, price_egp) VALUES ('Oil Change', 'Maintenance', 'Basic', 900), ('Brake Check', 'Brakes', 'Standard', 500)").run();

export const OIL = 1;
export const BRAKES = 2;
export const SATURDAY = '2099-01-03';
export const FRIDAY = '2099-01-02';

export const bookingFor = (change = {}) => ({
  service_id: BRAKES, slot_date: SATURDAY, slot_time: '09:00', car_brand: 'Kia', car_model: 'Rio', car_year: 2020,
  issue_description: 'Brake noise', contact_mobile: '01012345678', contact_email: 'c@x.eg', ...change,
});

export async function signIn(email) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: 'pw' }).expect(200);
  return agent;
}
