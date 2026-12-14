import { Router } from 'express';
import { getDb } from '../db/database.js';
import { hashPassword, verifyPassword, requireAuth } from '../middleware/auth.js';
import { validateRegistration } from '../middleware/validators.js';

const router = Router();

router.post('/login', (req, res, next) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string')
    return res.status(400).json({ error: 'Email and password are required.' });
  const row = getDb().prepare('SELECT * FROM users WHERE email = ?').get(email.trim());
  if (!row || !verifyPassword(password, row.password))
    return res.status(401).json({ error: 'Wrong email or password.' });
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.user = { id: row.id, name: row.full_name, email: row.email, role: row.role };
    res.json({ user: req.session.user });
  });
});

// Customers only: the role is fixed here and never read from the request
router.post('/register', (req, res, next) => {
  const { errors, data } = validateRegistration(req.body);
  if (Object.keys(errors).length) return res.status(422).json({ error: 'Validation failed.', fields: errors });
  const db = getDb();
  let id;
  try {
    id = db.prepare("INSERT INTO users (full_name, email, password, role) VALUES (?, ?, ?, 'customer')")
      .run(data.full_name, data.email, hashPassword(data.password)).lastInsertRowid;
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE')
      return res.status(409).json({ error: 'An account with this email already exists.', fields: { email: 'This email is already registered.' } });
    return next(err);
  }
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.user = { id, name: data.full_name, email: data.email, role: 'customer' };
    res.status(201).json({ user: req.session.user });
  });
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => (err ? next(err) : res.status(204).end()));
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.session.user }));

export default router;
