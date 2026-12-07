import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBooking, SLOT_CAPACITY } from '../middleware/validators.js';

const router = Router();
router.use(requireAuth);

const SELECT = `SELECT b.*, s.name AS service_name FROM bookings b JOIN services s ON s.id = b.service_id`;

function withItems(booking) {
  const items = getDb().prepare('SELECT * FROM estimate_items WHERE booking_id = ?').all(booking.id);
  const total = items.reduce((sum, i) => sum + i.amount_egp, 0);
  return { ...booking, estimate_items: items, estimate_total: total };
}

const find = (id) => getDb().prepare(`${SELECT} WHERE b.id = ?`).get(Number(id));

// Loads the booking; customers get 404 for other people's bookings
router.param('id', (req, res, next, id) => {
  const booking = find(id);
  const { user } = req.session;
  if (!booking || (user.role === 'customer' && booking.customer_id !== user.id))
    return res.status(404).json({ error: 'Booking not found.' });
  req.booking = booking;
  next();
});

router.get('/', (req, res) => {
  const { user } = req.session;
  const db = getDb();
  const rows = user.role === 'technician'
    ? db.prepare(`${SELECT} ORDER BY slot_date, slot_time`).all()
    : db.prepare(`${SELECT} WHERE customer_id = ? ORDER BY slot_date, slot_time`).all(user.id);
  res.json(rows.map(withItems));
});

router.get('/:id', (req, res) => res.json(withItems(req.booking)));

router.post('/', requireRole('customer'), (req, res) => {
  const db = getDb();
  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(req.body?.service_id));
  const { errors, data } = validateBooking(req.body, service);
  if (Object.keys(errors).length) return res.status(422).json({ error: 'Validation failed.', fields: errors });

  const id = db.transaction(() => {
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM bookings WHERE service_id = ? AND slot_date = ? AND slot_time = ?')
      .get(data.service_id, data.slot_date, data.slot_time);
    if (n >= SLOT_CAPACITY) return null;
    const row = {
      ...data,
      customer_id: req.session.user.id,
      reference_code: `BK-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    };
    const cols = Object.keys(row);
    return db.prepare(`INSERT INTO bookings (${cols.join(',')}) VALUES (${cols.map((c) => '@' + c).join(',')})`)
      .run(row).lastInsertRowid;
  }).immediate();

  if (id === null) return res.status(409).json({ error: 'This slot is full.' });
  res.status(201).json(withItems(find(id)));
});

router.delete('/:id', requireRole('customer'), (req, res) => {
  if (req.booking.status !== 'Booked') return res.status(409).json({ error: 'Work has already started.' });
  getDb().prepare('DELETE FROM bookings WHERE id = ?').run(req.booking.id);
  res.status(204).end();
});

router.patch('/:id/status', requireRole('technician'), (req, res) => {
  const { status } = req.body ?? {};
  const allowed = { Booked: 'In Progress', 'In Progress': 'Completed' };
  if (!status || allowed[req.booking.status] !== status)
    return res.status(409).json({ error: 'Illegal status change.' });
  if (status === 'Completed' && !withItems(req.booking).estimate_items.length)
    return res.status(409).json({ error: 'Add at least one cost line first.' });
  getDb().prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.booking.id);
  res.json(withItems(find(req.booking.id)));
});

router.patch('/:id/notes', requireRole('technician'), (req, res) => {
  const notes = req.body?.inspection_notes;
  if (typeof notes !== 'string' || notes.length > 2000)
    return res.status(422).json({ error: 'Notes must be text up to 2000 characters.' });
  getDb().prepare('UPDATE bookings SET inspection_notes = ? WHERE id = ?').run(notes.trim(), req.booking.id);
  res.json(withItems(find(req.booking.id)));
});

router.post('/:id/estimate-items', requireRole('technician'), (req, res) => {
  const description = String(req.body?.description ?? '').trim();
  const amount = req.body?.amount_egp;
  if (!description || description.length > 200 || !Number.isFinite(amount) || amount <= 0)
    return res.status(422).json({ error: 'A description and a positive amount are required.' });
  if (req.booking.status === 'Completed') return res.status(409).json({ error: 'Job is already completed.' });
  getDb().prepare('INSERT INTO estimate_items (booking_id, description, amount_egp) VALUES (?, ?, ?)')
    .run(req.booking.id, description, amount);
  res.status(201).json(withItems(find(req.booking.id)));
});

export default router;
