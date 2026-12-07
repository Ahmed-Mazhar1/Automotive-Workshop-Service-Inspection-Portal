import { initDb, closeDb } from './database.js';
import { hashPassword } from '../middleware/auth.js';

const db = initDb({ reset: true }); // wipes existing data
const user = db.prepare('INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, ?)');
user.run('Demo Customer', 'customer@workshop.eg', hashPassword('customer123'), 'customer');
user.run('Demo Technician', 'tech@workshop.eg', hashPassword('tech123'), 'technician');

const service = db.prepare('INSERT INTO services (name, category, tier, price_egp, description) VALUES (?, ?, ?, ?, ?)');
service.run('Oil Change', 'Maintenance', 'Basic', 900, 'Engine oil and filter replacement.');
service.run('Full Diagnostic', 'Diagnostics', 'Premium', 1200, 'Computer scan and inspection.');
service.run('Brake Check', 'Brakes', 'Standard', 500, 'Pads, discs and fluid check.');
service.run('AC Check', 'Maintenance', 'Standard', 600, 'Cooling performance and gas check.');

closeDb();
console.log('Database seeded.');
