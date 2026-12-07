import { Router } from 'express';
import { getDb } from '../db/database.js';
import { SLOT_TIMES, SLOT_CAPACITY, cairoNow, isDate, isFriday } from '../middleware/validators.js';

const router = Router();

router.get('/services', (req, res) => {
  const where = [];
  const args = [];
  for (const key of ['category', 'tier']) {
    if (req.query[key]) { where.push(`${key} = ?`); args.push(String(req.query[key])); }
  }
  if (req.query.q) { where.push('instr(lower(name), lower(?)) > 0'); args.push(String(req.query.q)); }
  const filter = where.length ? ` WHERE ${where.join(' AND ')}` : '';
  res.json(getDb().prepare(`SELECT * FROM services${filter} ORDER BY name`).all(...args));
});

router.get('/slots', (req, res) => {
  const { serviceId, date } = req.query;
  if (!isDate(date)) return res.status(400).json({ error: 'Enter a valid date.' });
  const db = getDb();
  if (!db.prepare('SELECT 1 FROM services WHERE id = ?').get(Number(serviceId)))
    return res.status(404).json({ error: 'Service not found.' });
  if (isFriday(date)) return res.json([]);
  const count = db.prepare('SELECT COUNT(*) AS n FROM bookings WHERE service_id = ? AND slot_date = ? AND slot_time = ?');
  res.json(SLOT_TIMES
    .filter((time) => `${date} ${time}` > cairoNow())
    .map((time) => ({ time, remaining: SLOT_CAPACITY - count.get(Number(serviceId), date, time).n }))
    .filter((slot) => slot.remaining > 0));
});

export default router;
