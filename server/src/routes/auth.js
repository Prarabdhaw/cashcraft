import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { COOKIE, cookieOptions, requireAuth, setSession } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

const publicUser = ({ google_sub, ...user }) => user;

export function authRoutes({ config, pool, verifyGoogleToken }) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 50, standardHeaders: true, legacyHeaders: false });

  router.post('/google', limiter, async (req, res) => {
    const { credential } = z.object({ credential: z.string().min(1).max(5000) }).parse(req.body);
    let profile;
    try {
      profile = await verifyGoogleToken(credential);
    } catch {
      throw new HttpError(401, 'Google sign-in failed');
    }
    if (!profile?.sub || !profile.email || profile.email_verified === false) {
      throw new HttpError(401, 'Google account email is not verified');
    }
    await pool.execute(
      `INSERT INTO users (google_sub, email, name, avatar_url) VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email = VALUES(email), name = VALUES(name), avatar_url = VALUES(avatar_url)`,
      [profile.sub, profile.email, profile.name || profile.email, profile.picture || null]);
    const [[user]] = await pool.execute(
      'SELECT id, google_sub, email, name, avatar_url, created_at FROM users WHERE google_sub = ?', [profile.sub]);
    setSession(res, config, user.id);
    res.json({ user: publicUser(user) });
  });

  router.get('/me', requireAuth(config, pool), (req, res) => res.json({ user: publicUser(req.user) }));

  router.post('/logout', (req, res) => {
    const { maxAge, ...options } = cookieOptions(config);
    res.clearCookie(COOKIE, options).status(204).end();
  });

  return router;
}
