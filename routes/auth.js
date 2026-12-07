import { Router } from 'express';
import { getDb } from '../db/database.js';
import { verifyPassword, requireAuth } from '../middleware/auth.js';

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

router.post('/logout', (req, res, next) => {
  req.session.destroy((err) => (err ? next(err) : res.status(204).end()));
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.session.user }));

export default router;
