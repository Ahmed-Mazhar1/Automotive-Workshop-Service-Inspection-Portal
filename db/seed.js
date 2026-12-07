import { initDb, closeDb } from './database.js';
import { hashPassword } from '../middleware/auth.js';

const { SEED_CUSTOMER_PASSWORD: customerPw, SEED_TECH_PASSWORD: techPw } = process.env;
if (!customerPw || !techPw) {
  console.error('Set SEED_CUSTOMER_PASSWORD and SEED_TECH_PASSWORD in .env');
  process.exit(1);
}

const db = initDb({ reset: true }); // wipes existing data
const user = db.prepare('INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, ?)');
user.run('Demo Customer', 'customer@workshop.eg', hashPassword(customerPw), 'customer');
user.run('Demo Technician', 'tech@workshop.eg', hashPassword(techPw), 'technician');

const service = db.prepare('INSERT INTO services (name, category, tier, price_egp, description) VALUES (?, ?, ?, ?, ?)');
service.run('Oil Change', 'Maintenance', 'Basic', 900, 'Engine oil and filter replacement.');
service.run('Full Diagnostic', 'Diagnostics', 'Premium', 1200, 'Computer scan and inspection.');
service.run('Brake Check', 'Brakes', 'Standard', 500, 'Pads, discs and fluid check.');
service.run('AC Check', 'Maintenance', 'Standard', 600, 'Cooling performance and gas check.');

closeDb();
console.log('Database seeded.');
