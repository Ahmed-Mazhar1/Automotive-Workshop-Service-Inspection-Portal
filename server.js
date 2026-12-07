import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { initDb } from './db/database.js';
import auth from './routes/auth.js';
import services from './routes/services.js';
import bookings from './routes/bookings.js';

initDb();
export const app = express();
app.use(express.json({ limit: '20kb' }));
app.use(session({
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict' },
}));
app.use(express.static(path.join(import.meta.dirname, 'public')));
app.use('/api/auth', auth);
app.use('/api', services);
app.use('/api/bookings', bookings);
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error.' : 'Bad request.' });
});

if (process.argv[1] === import.meta.filename) {
  app.listen(process.env.PORT || 3000, () => console.log(`http://localhost:${process.env.PORT || 3000}`));
}
