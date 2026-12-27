const buckets = new Map();

export function simpleRateLimit({ windowMs, max, keyFn, message }) {
  return (req, res, next) => {
    const key = keyFn ? keyFn(req) : req.ip;
    const now = Date.now();
    const entry = buckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    buckets.set(key, entry);
    if (entry.count > max) {
      const retrySec = Math.ceil((entry.resetAt - now) / 1000);
      return res.status(429).json({ message: message || "Too many requests. Please try again later.", retryAfterSeconds: retrySec });
    }
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    next();
  };
}
