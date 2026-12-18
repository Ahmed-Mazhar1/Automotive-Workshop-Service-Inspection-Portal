// Small in-memory limiter: at most `max` counted requests per client in `windowMs`.
// `countIf(res)` decides which responses count (default: all).
export function rateLimit({ windowMs, max, countIf = () => true }) {
  const hits = new Map(); // ip -> { count, resetAt }
  return (req, res, next) => {
    const now = Date.now();
    for (const [ip, h] of hits) if (h.resetAt <= now) hits.delete(ip);
    const entry = hits.get(req.ip);
    if (entry && entry.count >= max) {
      res.set('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
    }
    res.on('finish', () => {
      if (!countIf(res)) return;
      const current = hits.get(req.ip) ?? { count: 0, resetAt: Date.now() + windowMs };
      current.count += 1;
      hits.set(req.ip, current);
    });
    next();
  };
}
