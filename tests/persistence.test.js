// Starts the real server on a file database, makes changes, restarts the server,
// and checks the data is still there. This is the "survives a restart" evidence.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

const root = path.join(import.meta.dirname, '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'workshop-'));
const dbFile = path.join(dir, 'test.db');
const port = await new Promise((resolve) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const env = { ...process.env, DB_PATH: dbFile, PORT: String(port), SESSION_SECRET: 'test-secret', SEED_CUSTOMER_PASSWORD: 'customer-pass-1', SEED_TECH_PASSWORD: 'tech-pass-1' };
const url = (p) => `http://localhost:${port}${p}`;
let server;

async function start() {
  server = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 50; i += 1) {
    try { if ((await fetch(url('/api/services'))).ok) return; } catch { /* not ready yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
}
async function stop() {
  const exited = new Promise((r) => server.once('exit', r));
  server.kill();
  await exited;
}
async function call(p, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(url(p), { method, headers: { 'Content-Type': 'application/json', ...(cookie && { cookie }) }, body: body && JSON.stringify(body) });
  const json = res.status === 204 ? null : await res.json();
  return { status: res.status, json, cookie: res.headers.getSetCookie()[0]?.split(';')[0] };
}
const signIn = async (email, password) => (await call('/api/auth/login', { method: 'POST', body: { email, password } })).cookie;

// Windows keeps database files locked until the server has really exited, so wait for it,
// retry the delete, and never let a cleanup problem fail the test run.
after(async () => {
  if (server && server.exitCode === null) await stop();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp folder is cleaned by the OS later */ }
});

test('bookings, status, notes and cost lines survive a server restart', async () => {
  execFileSync(process.execPath, ['db/seed.js'], { cwd: root, env });
  await start();
  const customer = await signIn('customer@workshop.eg', 'customer-pass-1');
  const tech = await signIn('tech@workshop.eg', 'tech-pass-1');
  const made = await call('/api/bookings', { method: 'POST', cookie: customer, body: {
    service_id: 1, slot_date: '2099-01-03', slot_time: '09:00', car_brand: 'Toyota', car_model: 'Corolla', car_year: 2010,
    issue_description: 'Oil leak', contact_mobile: '01012345678', contact_email: 'c@x.eg', mileage_km: 120000 } });
  assert.equal(made.status, 201);
  const id = made.json.id;
  await call(`/api/bookings/${id}/status`, { method: 'PATCH', cookie: tech, body: { status: 'In Progress' } });
  await call(`/api/bookings/${id}/notes`, { method: 'PATCH', cookie: tech, body: { inspection_notes: 'Gasket worn' } });
  await call(`/api/bookings/${id}/estimate-items`, { method: 'POST', cookie: tech, body: { description: 'Gasket', amount_egp: 350 } });

  await stop();
  const db = new Database(dbFile, { readonly: true }); // the row is in the file itself
  const row = db.prepare('SELECT car_year, status FROM bookings WHERE id = ?').get(id);
  db.close();
  assert.deepEqual({ ...row }, { car_year: 2010, status: 'In Progress' });

  await start();
  const again = await call(`/api/bookings/${id}`, { cookie: await signIn('customer@workshop.eg', 'customer-pass-1') });
  assert.equal(again.status, 200);
  assert.equal(again.json.car_year, 2010);
  assert.equal(again.json.status, 'In Progress');
  assert.equal(again.json.inspection_notes, 'Gasket worn');
  assert.equal(again.json.estimate_total, 350);
  assert.equal((await call(`/api/bookings/${id}`, { cookie: tech })).status, 401, 'sessions are in memory and do not survive (known limitation)');
});
